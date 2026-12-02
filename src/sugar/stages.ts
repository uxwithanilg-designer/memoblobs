// Sugarfall — the journey's plan. 1,000 designed stages, then remix stages for ever. The twelve lands take turns five
// stages at a time (each land comes back later at a new hour of the day), and every fifth stage ends with that land's
// boss. Each stage has its own concept and is one long run of 3 to 8 rounds; every round is a new board shape with
// its own target, and only meeting the target clears the round (out of moves = play the round again). Difficulty
// rises with every stage: more rounds, six colours, thicker obstacles, faster chocolate, smarter rivals, bosses that
// strike more often and tighter move counts. After stage 1,000 the remix stages mix two concepts and add twists
// (six colours, sour rain, tight moves, giant boards) chosen by the stage number, so they never feel the same.
import { WORLDS, BOSSES, type World, type BossId } from "./worlds";
import { CHOCO, CRATE, FROST, BOMB, PIXIE, ROCKET_H, ROCKET_V, type RoundDef, type Wants } from "./board";
import { clamp, hash2, rng, type Rng } from "./util";

export const DESIGNED = 1000;
export const PER_VISIT = 5;
export type Concept = "harvest" | "jelly" | "frost" | "treats" | "choco" | "locks" | "duel" | "crates" | "rush" | "rainbow" | "mixed" | "boss";
export type GoalKind = "color" | "jelly" | "frost" | "crate" | "choco" | "lock" | "treat" | "make" | "boss" | "duel";
export interface Goal { k: GoalKind; c: number; need: number }
export type Mod = "rainbow" | "tight" | "sourRain" | "giant";
export interface StagePlan {
  n: number; world: World; wi: number; variant: number; d: number; remix: boolean; boss: BossId | null;
  concept: Concept; concept2: Concept | null; rounds: number; title: string; brief: string; mods: Mod[]; seed: number;
}
export interface RoundPlan {
  stage: number; r: number; of: number; def: RoundDef; goals: Goal[]; moves: number; colors: number; wants: Wants;
  label: string; brief: string; boss: { id: BossId; hp: number; every: number; count: number; hpObs: number } | null;
  duel: { skill: number; c: number } | null; finale: boolean; sourRain: number;
  /** how many of the auto-player's moves the player gets (shrinks as the journey goes on) */
  margin: number; concept: Concept;
}

export const CONCEPT_LABEL: Record<Concept, string> = {
  harvest: "Sweet Harvest", jelly: "Jelly Flood", frost: "Frostbite", treats: "Treat Express", choco: "Chocolate Siege", locks: "Licorice Locks",
  duel: "Sour Duel", crates: "Toffee Crates", rush: "Sugar Rush", rainbow: "Rainbow Hunt", mixed: "Sweet Mayhem", boss: "Boss Battle",
};
export const CONCEPT_ICON: Record<Concept, string> = {
  harvest: "🍬", jelly: "🟪", frost: "❄️", treats: "🍒", choco: "🍫", locks: "🔗", duel: "⚔️", crates: "📦", rush: "🚀", rainbow: "🌈", mixed: "🎲", boss: "👑",
};
export const GOAL_LABEL: Record<GoalKind, string> = {
  color: "Collect", jelly: "Clear the jelly", frost: "Break the frosting", crate: "Smash the toffee crates", choco: "Clear the chocolate",
  lock: "Free the locked candies", treat: "Bring down the cherries", make: "Make specials", boss: "Defeat the boss", duel: "Out-collect the rival",
};
export const MOD_LABEL: Record<Mod, string> = { rainbow: "Six colours", tight: "Tight moves", sourRain: "Sour rain", giant: "Giant boards" };
export const VARIANTS = ["Day", "Sunset", "Night", "Dawn"];
export const COLOR_NAME = ["Strawberry", "Orange", "Lemon", "Mint", "Blueberry", "Grape"];

const CYCLE: Concept[] = ["harvest", "jelly", "frost", "treats", "choco", "locks", "duel", "crates", "rush", "rainbow", "mixed"];
const TITLE_A: Record<Concept, string[]> = {
  harvest: ["Sweet Harvest in", "Candy Picking in", "Market Day at"], jelly: ["Jelly Flood at", "Wobbly Tides of", "Jam Session at"],
  frost: ["Frostbite in", "Sugar Glaze over", "Icing Storm at"], treats: ["Treat Express to", "Cherry Run through", "Delivery Day at"],
  choco: ["Chocolate Siege of", "Cocoa Creep at", "Fudge Flood in"], locks: ["Licorice Locks of", "Tangled Sweets at", "Bound Bonbons of"],
  duel: ["Sour Duel at", "Showdown with Zest at", "Rival Race in"], crates: ["Toffee Crates of", "Brittle Breaker at", "Crate Crash in"],
  rush: ["Sugar Rush in", "Special Delivery at", "Fireworks over"], rainbow: ["Rainbow Hunt in", "Every Flavour of", "Colour Carnival at"],
  mixed: ["Sweet Mayhem in", "Candy Chaos at", "Grand Tour of"], boss: ["Showdown in", "The Sour Throne of", "Reckoning at"],
};

export function difficulty(n: number) { return n > DESIGNED ? 1 : Math.pow(clamp((n - 1) / 900, 0, 1), 0.85); }

export function stagePlan(n: number): StagePlan {
  n = Math.max(1, Math.floor(n));
  const remix = n > DESIGNED;
  const r = rng(n * 7919 + 13);
  const visit = Math.floor((n - 1) / PER_VISIT);
  const wi = remix ? Math.floor(hash2(n, 3) * WORLDS.length) % WORLDS.length : visit % WORLDS.length;
  const world = WORLDS[wi];
  const variant = remix ? Math.floor(hash2(n, 5) * 4) % 4 : Math.floor(visit / WORLDS.length) % 4;
  const d = difficulty(n);
  const isBoss = n % PER_VISIT === 0;
  const before = (n - 1) - Math.floor((n - 1) / PER_VISIT);
  let concept: Concept = isBoss ? "boss" : n === 1 ? "harvest" : n === 2 ? "jelly" : n === 3 ? "frost" : n === 4 ? "treats" : CYCLE[(before * 5 + wi * 3) % CYCLE.length];
  let concept2: Concept | null = null;
  const mods: Mod[] = [];
  if (remix) {
    if (!isBoss) concept = CYCLE[Math.floor(hash2(n, 9) * CYCLE.length) % CYCLE.length];
    concept2 = CYCLE[Math.floor(hash2(n, 10) * CYCLE.length) % CYCLE.length];
    if (concept2 === concept || concept2 === "duel") concept2 = "mixed";
    const all: Mod[] = ["rainbow", "tight", "sourRain", "giant"];
    const k = 1 + (hash2(n, 11) < 0.45 ? 1 : 0);
    for (let i = 0; i < k; i++) { const m = all[Math.floor(hash2(n, 13 + i) * all.length) % all.length]; if (!mods.includes(m)) mods.push(m); }
  }
  // long stages: 3 rounds at the start, up to 8 at the top
  const rounds = n <= 2 ? 3 : clamp(3 + Math.floor(d * 4.2) + (hash2(n, 21) < 0.35 ? 1 : 0) + (isBoss ? 0 : 0) + (mods.includes("giant") ? 1 : 0), 3, 8);
  const place = world.name;
  const title = `${TITLE_A[concept][Math.floor(r() * 3)]} ${place}`;
  const boss = isBoss ? world.boss : null;
  const brief = isBoss && boss
    ? `Fight through ${rounds - 1} rounds of ${world.short}, then beat ${BOSSES[boss].name}, ${BOSSES[boss].title}.`
    : briefFor(concept, rounds, world);
  return { n, world, wi, variant, d, remix, boss, concept, concept2, rounds, title, brief, mods, seed: n * 104729 + 7 };
}
function briefFor(c: Concept, rounds: number, w: World) {
  const t = `${rounds} rounds`;
  switch (c) {
    case "harvest": return `Collect the flavours ${w.short} asks for — ${t}, every target a little bigger.`;
    case "jelly": return `Jelly is everywhere: clear every layer under the candies, ${t} in a row.`;
    case "frost": return `Break the sugar frosting locking up the board — ${t}.`;
    case "treats": return `Bring the cherries down to the bottom of the board — ${t}.`;
    case "choco": return `Chocolate grows every turn you don't break any. Stop it — ${t}.`;
    case "locks": return `Licorice has tied the candies down. Free them all — ${t}.`;
    case "duel": return `Zest the Sourling wants your candy. Out-collect the rival, ${t}.`;
    case "crates": return `Toffee crates block the way. Smash them all — ${t}.`;
    case "rush": return `Make rockets, bombs, pixies and prisms on demand — ${t}.`;
    case "rainbow": return `Collect every flavour at once — ${t}.`;
    case "mixed": return `Two targets in every round — ${t} of sweet mayhem.`;
    default: return `${t}.`;
  }
}

// ---------------------------------------------------------------- board shapes
type Shape = "full" | "notch" | "diamond" | "hourglass" | "ring" | "cross" | "heart" | "pillars" | "arch" | "steps" | "islands" | "bowl" | "holes" | "octagon";
const SHAPES: Shape[] = ["full", "notch", "diamond", "hourglass", "ring", "cross", "heart", "pillars", "arch", "steps", "islands", "bowl", "holes", "octagon"];

function makeMask(s: Shape, w: number, h: number, r: Rng): number[] {
  const m = new Array(w * h).fill(1);
  const cx = (w - 1) / 2, cy = (h - 1) / 2;
  const off = (x: number, y: number) => { if (x >= 0 && y >= 0 && x < w && y < h) { m[y * w + x] = 0; m[y * w + (w - 1 - x)] = 0; } };
  switch (s) {
    case "notch": for (let k = 0; k < 2; k++) for (let j = 0; j < 2 - k; j++) { off(k, j); off(k, h - 1 - j); } break;
    case "octagon": for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = Math.abs(x - cx), dy = Math.abs(y - cy); if (dx + dy > cx + cy - 2.1) off(x, y); } break;
    case "diamond": for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = Math.abs(x - cx), dy = Math.abs(y - cy); if (dx / (cx + 0.9) + dy / (cy + 0.9) > 1.18) off(x, y); } break;
    case "hourglass": for (let y = 0; y < h; y++) { const k = Math.round(Math.max(0, 1.6 - Math.abs(y - cy) * 0.75)); for (let x = 0; x < k; x++) off(x, y); } break;
    case "ring": { const hx = w % 2 ? 1 : 2; for (let y = Math.floor(cy) - (h % 2 ? 0 : 0); y <= Math.ceil(cy); y++) for (let x = Math.floor(cx - (hx - 1) / 2); x <= Math.ceil(cx + (hx - 1) / 2); x++) off(x, y); break; }
    case "cross": for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const ex = x < 2 || x > w - 3, ey = y < 2 || y > h - 3; if (ex && ey) off(x, y); } break;
    case "heart": off(0, 0); off(Math.floor(cx), 0); if (w % 2 === 1) m[Math.floor(cx)] = 0; for (let y = h - 3; y < h; y++) for (let x = 0; x <= y - (h - 3); x++) off(x, y); break;
    case "pillars": { const px = w >= 9 ? 2 : 1; for (let y = Math.floor(cy) - 1; y <= Math.ceil(cy) + 1; y++) off(px, y); break; }
    case "arch": for (let y = h - 2; y < h; y++) for (let x = Math.floor(cx) - (w % 2 ? 0 : 0); x <= Math.ceil(cx); x++) off(x, y); break;
    case "steps": for (let y = h - 3; y < h; y++) for (let x = 0; x < y - (h - 4); x++) off(x, y); break;
    case "islands": if (w % 2) { for (let y = 2; y < h - 2; y++) m[y * w + Math.floor(cx)] = 0; } else { for (let y = 2; y < h - 2; y += 2) off(Math.floor(cx), y); } break;
    case "bowl": for (let y = 0; y < 2; y++) for (let x = 0; x < 2 - y; x++) off(x, y); break;
    case "holes": for (let k = 0; k < 3; k++) off(1 + Math.floor(r() * (cx - 1)), 1 + Math.floor(r() * (h - 2))); break;
    default: break;
  }
  // keep every column alive
  for (let x = 0; x < w; x++) { let c = 0; for (let y = 0; y < h; y++) c += m[y * w + x]; if (c < 3) for (let y = h - 3; y < h; y++) m[y * w + x] = 1; }
  return m;
}

// ---------------------------------------------------------------- obstacle layouts (always mirrored left-right)
function cellsOf(pattern: string, m: number[], w: number, h: number, r: Rng): number[] {
  const out: number[] = [];
  const cx = (w - 1) / 2, cy = (h - 1) / 2;
  const add = (x: number, y: number) => { const i = y * w + x, j = y * w + (w - 1 - x); if (m[i] && !out.includes(i)) out.push(i); if (m[j] && !out.includes(j)) out.push(j); };
  for (let y = 0; y < h; y++) for (let x = 0; x <= cx; x++) {
    const dx = Math.abs(x - cx), dy = Math.abs(y - cy);
    let on = false;
    switch (pattern) {
      case "all": on = true; break;
      case "bottom": on = y >= h - 3; break;
      case "bottom2": on = y >= h - 2; break;
      case "top": on = y <= 2; break;
      case "center": on = dx + dy <= 2.6; break;
      case "bigcenter": on = dx + dy <= 3.8; break;
      case "checker": on = (x + y) % 2 === 0; break;
      case "frame": on = x === 0 || y === 0 || y === h - 1; break;
      case "band": on = Math.abs(y - cy) <= 0.6; break;
      case "bands": on = y % 3 === 1; break;
      case "cols": on = x === 1 || (x === Math.floor(cx) && w % 2 === 1); break;
      case "corners": on = (x <= 1 && (y <= 1 || y >= h - 2)); break;
      case "diag": on = Math.abs(x - y % (Math.ceil(cx) + 1)) <= 0; break;
      case "ringband": on = Math.max(dx, dy) >= 1.4 && Math.max(dx, dy) <= 2.6; break;
      case "lowcorners": on = x <= 2 && y >= h - 3; break;
      case "scatter": on = r() < 0.28; break;
      case "lower": on = y >= Math.floor(h / 2); break;
      default: on = false;
    }
    if (on) add(x, y);
  }
  return out;
}

// ---------------------------------------------------------------- rounds
const ROUND_CONCEPTS: Record<Concept, Concept[]> = {
  harvest: ["harvest"], jelly: ["jelly"], frost: ["frost"], treats: ["treats"], choco: ["choco"], locks: ["locks"], duel: ["duel"],
  crates: ["crates"], rush: ["rush"], rainbow: ["rainbow"], mixed: ["harvest", "jelly", "frost", "treats", "locks", "crates", "choco", "rush"], boss: ["mixed"],
};

export function roundPlan(sp: StagePlan, r: number): RoundPlan {
  const n = sp.n, d = sp.d;
  const rr = rng(sp.seed + r * 7333 + 1);
  const finale = r === sp.rounds - 1;
  const bossRound = !!sp.boss && finale;
  // the round's difficulty inside the stage climbs a little too
  const dr = clamp(d + (r / Math.max(1, sp.rounds - 1)) * 0.06, 0, 1);
  const giant = sp.mods.includes("giant");
  const w = giant || dr > 0.35 || rr() < 0.4 ? 9 : 8;
  const h = giant || dr > 0.25 || rr() < 0.5 ? 9 : 8;
  const shape: Shape = n === 1 && r === 0 ? "full" : SHAPES[Math.floor(hash2(n * 13 + r, 31) * SHAPES.length) % SHAPES.length];
  const mask = makeMask(shape, w, h, rr);
  const colors = sp.mods.includes("rainbow") || (dr > 0.32 && rr() < 0.35 + dr * 0.6) ? 6 : 5;
  const jelly = new Array(w * h).fill(0), cover = new Array(w * h).fill(0), coverHp = new Array(w * h).fill(0), lock = new Array(w * h).fill(0);
  const goals: Goal[] = [];
  let treats = 0;
  const presets: [number, number][] = [];
  // which concept this round plays
  let c: Concept;
  if (bossRound) c = "boss";
  else {
    const pool = ROUND_CONCEPTS[sp.concept === "boss" ? "mixed" : sp.concept];
    c = sp.concept === "mixed" || sp.concept === "boss" ? pool[Math.floor(hash2(n + r * 17, 41) * pool.length) % pool.length] : pool[0];
    if (sp.concept2 && r % 2 === 1) c = sp.concept2 === "mixed" ? pool[(r * 3) % pool.length] : sp.concept2;
  }
  const usedColor = (k: number) => Math.floor(hash2(n * 31 + r, 51 + k) * colors) % colors;
  const pat = (list: string[]) => list[Math.floor(rr() * list.length) % list.length];
  const place = (pattern: string) => cellsOf(pattern, mask, w, h, rr);
  const addGoal = (k: GoalKind, cc: number, need: number) => { if (need > 0 && !goals.some((g) => g.k === k && g.c === cc)) goals.push({ k, c: cc, need: Math.round(need) }); };
  let movesBase = 0;
  const apply = (cc: Concept, weight = 1) => {
    switch (cc) {
      case "harvest": {
        const k = dr < 0.15 ? 1 : dr < 0.6 ? 2 : 3;
        const per = Math.round((34 + dr * 50) * (k === 1 ? 1.25 : k === 2 ? 1 : 0.85) * weight);
        for (let j = 0; j < k; j++) addGoal("color", (usedColor(0) + j * 2) % colors, per);
        movesBase += (per * k) / (colors === 6 ? 1.1 : 1.35);
        break;
      }
      case "rainbow": {
        const per = Math.round((13 + dr * 18) * weight);
        for (let j = 0; j < Math.min(colors, 4 + Math.floor(dr * 2.5)); j++) addGoal("color", (usedColor(0) + j) % colors, per);
        movesBase += (per * goals.filter((g) => g.k === "color").length) / 1.9;
        break;
      }
      case "jelly": {
        const cells = place(pat(dr < 0.2 ? ["lower", "bigcenter", "bands", "checker"] : ["all", "bigcenter", "checker", "lower", "ringband", "frame"]));
        const two = dr > 0.3 ? cells.filter(() => rr() < dr * 0.7) : [];
        for (const i of cells) jelly[i] = 1;
        for (const i of two) jelly[i] = 2;
        const L = cells.length + two.length;
        addGoal("jelly", -1, L);
        movesBase += 6 + L * 0.42 * weight;
        break;
      }
      case "frost": {
        const cells = place(pat(dr < 0.2 ? ["bands", "ringband", "checker"] : ["bands", "cols", "ringband", "lower", "checker", "frame"])).slice(0, 18 + Math.floor(dr * 16));
        let hp = 0;
        for (const i of cells) { if (lock[i]) continue; cover[i] = FROST; coverHp[i] = 1 + (rr() < dr * 1.1 ? 1 : 0) + (rr() < dr * 0.5 ? 1 : 0); hp += coverHp[i]; }
        addGoal("frost", -1, hp);
        movesBase += 6 + hp * 0.55 * weight;
        break;
      }
      case "crates": {
        const cells = place(pat(["bottom2", "lowcorners", "corners", "band", "cols"])).slice(0, 10 + Math.floor(dr * 12));
        let hp = 0;
        for (const i of cells) { if (lock[i]) continue; cover[i] = CRATE; coverHp[i] = 1 + (rr() < 0.3 + dr * 0.6 ? 1 : 0); hp += coverHp[i]; }
        addGoal("crate", -1, hp);
        movesBase += 6 + hp * 0.6 * weight;
        break;
      }
      case "choco": {
        const cells = place(pat(["lowcorners", "bottom2", "corners"])).slice(0, 3 + Math.floor(dr * 6));
        for (const i of cells) { cover[i] = CHOCO; coverHp[i] = 1; }
        addGoal("choco", -1, cells.length);
        movesBase += 10 + cells.length * 1.25 * weight;
        break;
      }
      case "locks": {
        const cells = place(pat(["scatter", "checker", "ringband", "bigcenter"])).slice(0, 9 + Math.floor(dr * 13));
        for (const i of cells) if (!cover[i]) lock[i] = 1;
        const L = cells.filter((i) => lock[i]).length;
        addGoal("lock", -1, L);
        movesBase += 6 + L * 0.85 * weight;
        break;
      }
      case "treats": {
        treats = Math.round((3 + Math.floor(dr * 4)) * weight) || 2;
        addGoal("treat", -1, treats);
        movesBase += 6 + treats * 5.2;
        break;
      }
      case "rush": {
        const need = Math.round((6 + dr * 10) * weight);
        addGoal("make", -1, need);
        movesBase += need * 2.6;
        break;
      }
      case "duel": break;
      default: break;
    }
  };
  let duel: RoundPlan["duel"] = null;
  let boss: RoundPlan["boss"] = null;
  if (c === "boss" && sp.boss) {
    // a mixed board, then the boss above it
    apply(pat(["jelly", "frost", "locks", "crates"]) as Concept, 0.5);
    const hp = Math.round(220 + dr * 320);
    boss = { id: sp.boss, hp, every: dr < 0.3 ? 4 : 3, count: 2 + Math.floor(dr * 2.5), hpObs: 1 + (dr > 0.6 ? 1 : 0) };
    goals.unshift({ k: "boss", c: -1, need: hp });
    movesBase += hp / 6.5;
  } else if (c === "duel") {
    const cc = usedColor(0);
    duel = { skill: clamp(0.45 + dr * 0.5, 0.45, 0.95), c: cc };
    goals.push({ k: "duel", c: cc, need: 0 });
    if (dr > 0.3) apply(pat(["jelly", "frost", "locks"]) as Concept, 0.4);
    movesBase = 14 + Math.floor(dr * 10);
  } else if (c === "mixed") {
    apply("harvest", 0.6); apply(pat(["jelly", "frost", "locks", "crates"]) as Concept, 0.7);
  } else {
    apply(c);
    // later rounds add a second target
    if (dr > 0.22 && (r % 2 === 1 || finale) && c !== "rush") apply(pat(["harvest", "jelly", "frost", "locks"]) as Concept, 0.45);
  }
  // at most 40% of the board starts under obstacles (frosting, crates and chocolate first go; then locks)
  {
    const cells: number[] = []; for (let i = 0; i < w * h; i++) if (mask[i]) cells.push(i);
    const cap = Math.floor(cells.length * 0.4);
    const blocked = cells.filter((i) => cover[i] || lock[i]);
    for (let k = blocked.length - 1; k >= cap; k--) { const i = blocked[Math.floor(rr() * blocked.length)]; cover[i] = 0; coverHp[i] = 0; lock[i] = 0; }
  }
  // never wall a row off completely: candies must always find a way down
  for (let y = 0; y < h; y++) {
    let open = 0, cells = 0;
    for (let x = 0; x < w; x++) { const i = y * w + x; if (!mask[i]) continue; cells++; if (!cover[i]) open++; }
    if (cells && open < 2) for (const x of [Math.floor((w - 1) / 2), Math.ceil((w - 1) / 2), 0, w - 1]) { const i = y * w + x; if (mask[i] && cover[i] !== CHOCO) { cover[i] = 0; coverHp[i] = 0; } }
  }
  // goals that count obstacles count what is really on the board
  for (const g of goals) {
    if (g.k === "frost" || g.k === "crate") { let s = 0; const kk = g.k === "frost" ? FROST : CRATE; for (let i = 0; i < w * h; i++) if (cover[i] === kk) s += coverHp[i]; g.need = s; }
    if (g.k === "lock") { let s = 0; for (let i = 0; i < w * h; i++) if (lock[i] && !cover[i]) s++; g.need = s; }
    if (g.k === "jelly") { let s = 0; for (let i = 0; i < w * h; i++) if (mask[i]) s += jelly[i]; g.need = s; }
  }
  for (let i = goals.length - 1; i >= 0; i--) if (goals[i].need <= 0 && goals[i].k !== "duel") goals.splice(i, 1);
  if (!goals.length) goals.push({ k: "color", c: usedColor(0), need: 20 });
  // a few starting specials on the hardest finales (big boards need a spark)
  if (finale && dr > 0.4) for (let k = 0; k < 2; k++) {
    const i = Math.floor(rr() * w * h);
    if (mask[i] && !cover[i] && !lock[i]) presets.push([i, [ROCKET_H, ROCKET_V, BOMB, PIXIE][Math.floor(rr() * 4)]]);
  }
  // moves: a first guess here; the planner replays the round with the auto-player and sets the real count from
  // how many moves it needed, times this margin (generous at the start, tight at the top)
  const margin = (1.8 - dr * 0.5) * (sp.mods.includes("tight") ? 0.9 : 1) * (finale ? 0.96 : 1) + (n <= 10 ? 0.45 : n <= 40 ? 0.2 : 0);
  const moves = duel ? movesBase : Math.round(clamp(movesBase * margin, 12, 80));
  const wants: Wants = {
    colors: goals.filter((g) => g.k === "color" || g.k === "duel").map((g) => g.c),
    jelly: goals.some((g) => g.k === "jelly"), frost: goals.some((g) => g.k === "frost"), choco: goals.some((g) => g.k === "choco"),
    crate: goals.some((g) => g.k === "crate"), lock: goals.some((g) => g.k === "lock"), treat: goals.some((g) => g.k === "treat"),
    any: goals.some((g) => g.k === "boss" || g.k === "make"),
  };
  const def: RoundDef = { w, h, colors, seed: sp.seed * 31 + r * 977 + 5, mask, jelly, cover, coverHp, lock, treats, presets };
  const label = bossRound && sp.boss ? `${BOSSES[sp.boss].name}` : c === "duel" ? "Sour Duel" : CONCEPT_LABEL[c === "boss" ? "mixed" : c];
  const sourRain = sp.mods.includes("sourRain") ? 6 : 0;
  return { stage: n, r, of: sp.rounds, def, goals, moves, colors, wants, label, brief: roundBrief(goals, duel, boss), boss, duel, finale, sourRain, margin, concept: c };
}

function roundBrief(goals: Goal[], duel: RoundPlan["duel"], boss: RoundPlan["boss"]) {
  if (boss) return `Every match hits ${BOSSES[boss.id].name}. Every ${boss.every} moves it strikes back.`;
  if (duel) return `Collect more ${COLOR_NAME[duel.c]} than Zest before the moves run out.`;
  return goals.map((g) => g.k === "color" ? `${g.need} ${COLOR_NAME[g.c]}` : g.k === "make" ? `make ${g.need} specials` : g.k === "treat" ? `${g.need} cherries down` : GOAL_LABEL[g.k].toLowerCase()).join(" · ");
}
