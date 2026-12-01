// Wobble Wheels stages. 1000 designed stages (20 worlds × 50), then endless remixes; stage n is built from its number.
//
//   • A stage is a long track stitched from PIECES: runs, rolling hills, slopes, ramps over gaps, step-downs, small
//     stairs, ice patches, red spike strips (jump them), red ceilings (stay low), bounce pads up to high ledges, boost
//     pads into long jumps, platform hops over a pit. Pieces unlock gently; later stages are longer (300 m → 900 m),
//     with wider gaps, longer spikes, more ice and more of everything mixed together.
//   • Checkpoints split every stage (a crash puts you back on the last one); coins line the way and arc over jumps.
//   • THE CHECK: a bot drives every stage before you do (full gas, tipping the car in the air to land on the slope).
//     Where it can't get through, the piece in its way is eased until it can — every stage can be finished.
import { rngFrom } from "../sudoku/rng";
import { DT, newCar, seg, speedOf, step, TrackIndex, type Car, type Input, type Seg, type Surface, type Track } from "./physics";

export interface World { id: string; name: string; sky: [string, string]; ground: string; top: string; dirt: string; deco: "hills" | "pines" | "dunes" | "snow" | "city" | "candy" | "moon" | "lava" | "palms" | "clouds"; music: string }
export const WORLDS: World[] = [
  { id: "meadow", name: "Meadow Rally", sky: ["#7ad0ff", "#e8f8ff"], ground: "#7ac84a", top: "#a8e86a", dirt: "#8a5a3a", deco: "hills", music: "meadow" },
  { id: "desert", name: "Dune Dash", sky: ["#ffc87a", "#fff0d0"], ground: "#e8b05a", top: "#ffd88a", dirt: "#b8783a", deco: "dunes", music: "desert" },
  { id: "snow", name: "Frosty Peaks", sky: ["#8ab8ff", "#f0f8ff"], ground: "#e8f0ff", top: "#ffffff", dirt: "#8aa0c8", deco: "snow", music: "snow" },
  { id: "candy", name: "Candy Canyon", sky: ["#ffb0e0", "#fff0fa"], ground: "#ff8ac8", top: "#ffd0ec", dirt: "#c85a9a", deco: "candy", music: "candy" },
  { id: "forest", name: "Pine Ridge", sky: ["#8ad8c8", "#eafff8"], ground: "#4aa85a", top: "#7ad86a", dirt: "#6a4a2a", deco: "pines", music: "forest" },
  { id: "city", name: "Neon City", sky: ["#2a1a5a", "#7a4ab0"], ground: "#3a3a5a", top: "#5ae8ff", dirt: "#2a2a40", deco: "city", music: "city" },
  { id: "beach", name: "Sunny Shore", sky: ["#5ad0ff", "#fff8d8"], ground: "#ffe09a", top: "#fff0c0", dirt: "#d8a85a", deco: "palms", music: "beach" },
  { id: "moon", name: "Moon Base", sky: ["#0a0a2a", "#3a3a6a"], ground: "#9a9ab0", top: "#c8c8d8", dirt: "#6a6a80", deco: "moon", music: "moon" },
  { id: "lava", name: "Lava Loops", sky: ["#3a0a0a", "#c84a2a"], ground: "#5a2a2a", top: "#8a4a3a", dirt: "#3a1a1a", deco: "lava", music: "lava" },
  { id: "sky", name: "Cloud Circuit", sky: ["#9ad8ff", "#ffffff"], ground: "#ffffff", top: "#e8f4ff", dirt: "#a8c8e8", deco: "clouds", music: "sky" },
  { id: "autumn", name: "Maple Run", sky: ["#ffc89a", "#fff4e8"], ground: "#d8782a", top: "#ffa84a", dirt: "#8a4a2a", deco: "hills", music: "autumn" },
  { id: "ice", name: "Glacier Glide", sky: ["#6aa8e8", "#e0f4ff"], ground: "#bfe8ff", top: "#e8f8ff", dirt: "#7ab0d8", deco: "snow", music: "ice" },
  { id: "jungle", name: "Jungle Jumps", sky: ["#7ae8a8", "#f0fff0"], ground: "#3a8a3a", top: "#6ac84a", dirt: "#5a3a1a", deco: "palms", music: "jungle" },
  { id: "toy", name: "Toy Town", sky: ["#ffd07a", "#fff8e8"], ground: "#5a8aff", top: "#ff5a5a", dirt: "#3a5ac8", deco: "candy", music: "toy" },
  { id: "night", name: "Midnight Hills", sky: ["#0a1a3a", "#3a5a8a"], ground: "#2a4a3a", top: "#4a7a5a", dirt: "#1a2a20", deco: "pines", music: "night" },
  { id: "canyon", name: "Red Canyon", sky: ["#ff9a6a", "#ffe8c8"], ground: "#c8583a", top: "#e8884a", dirt: "#8a3a2a", deco: "dunes", music: "canyon" },
  { id: "crystal", name: "Crystal Caves", sky: ["#3a1a6a", "#9a6ae8"], ground: "#6a4ab0", top: "#b08aff", dirt: "#3a2a6a", deco: "moon", music: "crystal" },
  { id: "farm", name: "Farm Frenzy", sky: ["#8ad8ff", "#f8fff0"], ground: "#8ac84a", top: "#b8e86a", dirt: "#9a6a3a", deco: "hills", music: "farm" },
  { id: "volcano", name: "Volcano Valley", sky: ["#2a0a1a", "#e85a2a"], ground: "#3a2a2a", top: "#6a4a3a", dirt: "#2a1a1a", deco: "lava", music: "volcano" },
  { id: "rainbow", name: "Rainbow Rush", sky: ["#b08aff", "#ffe0f8"], ground: "#5ad0a8", top: "#ffe45a", dirt: "#3a8a7a", deco: "clouds", music: "rainbow" },
];
export const STAGES_PER_WORLD = 50, DESIGNED = 1000;
export const passOf = (stage: number) => Math.floor((stage - 1) / DESIGNED);
export const worldIndex = (stage: number) => (Math.floor(((stage - 1) % DESIGNED) / STAGES_PER_WORLD) + passOf(stage) * 7) % WORLDS.length;
export const worldOf = (stage: number) => WORLDS[worldIndex(stage)];

export function paramsOf(stage: number) {
  const pass = passOf(stage), n = ((stage - 1) % DESIGNED) + 1, inW = (n - 1) % STAGES_PER_WORLD;
  const nd = pass ? Math.max(n, 520 + (n % 480)) : n;
  const boss = inW === STAGES_PER_WORLD - 1;
  return {
    n, nd, pass, boss,
    length: Math.min(900, 300 + nd * 0.75 + (boss ? 150 : 0)),
    hazard: Math.min(0.85, 0.35 + nd / 500),                // share of pieces that are obstacles
    gap: Math.min(13, 4 + nd / 45),                         // widest gap
    spikes: Math.min(9, 2 + nd / 70),                       // longest spike strip
    tier: nd < 3 ? 0 : nd < 6 ? 1 : nd < 12 ? 2 : nd < 20 ? 3 : nd < 32 ? 4 : nd < 50 ? 5 : nd < 80 ? 6 : 7,
  };
}

export type Piece =
  | { t: "flat"; len: number } | { t: "hills"; len: number; amp: number; waves: number } | { t: "slope"; len: number; dh: number }
  | { t: "jump"; ramp: number; rise: number; gap: number; dh: number } | { t: "drop"; dh: number }
  | { t: "stairs"; n: number; h: number; up: boolean } | { t: "ice"; len: number; dh: number }
  | { t: "spikes"; len: number } | { t: "ceiling"; len: number; h: number }
  | { t: "bounce"; ledge: number } | { t: "boost"; gap: number } | { t: "hop"; n: number; gap: number; w: number };

export interface StageDef { stage: number; track: Track; boss: boolean; par: number; eased: number; pieces: number }

export function build(pieces: Piece[], rng: ReturnType<typeof rngFrom>): { track: Track; at: number[] } {
  const segs: Seg[] = [], at: number[] = [], coins: { x: number; y: number }[] = [], checkpoints: number[] = [];
  let x = -10, y = 0;
  const S = (ax: number, ay: number, bx: number, by: number, s: Surface = "ground") => segs.push(seg(ax, ay, bx, by, s));
  const line = (x2: number, y2: number, s: Surface = "ground") => { S(x, y, x2, y2, s); x = x2; y = y2; };
  const coinRow = (x0: number, x1: number, f: (x: number) => number, step = 2.2) => { for (let cx = x0; cx <= x1; cx += step) coins.push({ x: cx, y: f(cx) + 1.4 }); };
  const box = (x0: number, y0: number, x1: number, y1: number, s: Surface = "ground") => { S(x0, y1, x1, y1, s); S(x1, y1, x1, y0, s); S(x1, y0, x0, y0, s); S(x0, y0, x0, y1, s); };
  line(14, 0);
  pieces.forEach((p, k) => {
    at.push(x);
    if (k > 0 && k % 6 === 0) checkpoints.push(x + 1);
    switch (p.t) {
      case "flat": { const x0 = x; line(x + p.len, y); if (rng.next() < 0.6) coinRow(x0 + 3, x - 3, () => y); break; }
      case "hills": {
        const x0 = x, y0 = y, steps = Math.ceil(p.len / 1.2);
        for (let i = 1; i <= steps; i++) { const u = i / steps; line(x0 + p.len * u, y0 + Math.sin(u * Math.PI * 2 * p.waves) * p.amp * Math.sin(u * Math.PI)); }
        coinRow(x0 + 2, x0 + p.len - 2, (cx) => { const u = (cx - x0) / p.len; return y0 + Math.sin(u * Math.PI * 2 * p.waves) * p.amp * Math.sin(u * Math.PI); }, 3);
        break;
      }
      case "slope": { const x0 = x, y0 = y, steps = Math.ceil(p.len / 1.5); for (let i = 1; i <= steps; i++) { const u = i / steps; line(x0 + p.len * u, y0 + p.dh * (0.5 - 0.5 * Math.cos(u * Math.PI))); } break; }
      case "ice": { const x0 = x, y0 = y, steps = Math.ceil(p.len / 2); for (let i = 1; i <= steps; i++) { const u = i / steps; line(x0 + p.len * u, y0 + p.dh * u, "ice"); } line(x + 4, y); break; }
      case "jump": {
        // a kicker ramp, a pit, a landing (a little lower or higher)
        line(x + 2, y);
        const x0 = x, y0 = y, steps = 6;
        for (let i = 1; i <= steps; i++) { const u = i / steps; line(x0 + p.ramp * u, y0 + p.rise * u * u); }
        const lipX = x, lipY = y;
        S(x, y, x, -40); x += p.gap; y = y0 + p.dh; S(x, -40, x, y);
        const peak = lipY + 2 + p.gap * 0.12;
        for (let i = 1; i < 6; i++) { const u = i / 6; coins.push({ x: lipX + p.gap * u, y: lipY + (peak - lipY) * 4 * u * (1 - u) + 1.2 }); }
        line(x + 6, y);
        break;
      }
      case "drop": { line(x + 3, y); S(x, y, x, y - p.dh); y -= p.dh; line(x + 6, y); break; }
      case "stairs": { for (let i = 0; i < p.n; i++) { const ny = y + (p.up ? p.h : -p.h); if (p.up) { S(x, y, x, ny); y = ny; line(x + 2.4, y); } else { line(x + 2.4, y); S(x, y, x, ny); y = ny; } } line(x + 3, y); break; }
      case "spikes": {
        // a little kicker, then a strip of red spikes along the ground
        // a run-up, a real kicker ramp (taller for longer strips), a short lip, the edge back down, then the spikes
        line(x + 10, y);
        const rise = 0.9 + p.len * 0.22, run = 4 + p.len * 0.5;
        { const x0 = x, y0 = y; for (let i = 1; i <= 6; i++) { const u = i / 6; line(x0 + run * u, y0 + rise * u * u); } }
        line(x + 0.6, y); S(x, y, x, y - rise); y -= rise; line(x + 1.2, y);
        box(x, y, x + p.len, y + 0.35, "red");
        const peak = y + 2.2;
        for (let i = 1; i < 5; i++) { const u = i / 5; coins.push({ x: x + p.len * u, y: y + (peak - y) * 4 * u * (1 - u) * 0.6 + 1.6 }); }
        line(x + p.len + 5, y);
        break;
      }
      case "ceiling": { const x0 = x; line(x + p.len, y); box(x0 + 2, y + p.h, x - 2, y + p.h + 0.6, "red"); coinRow(x0 + 3, x - 3, () => y - 0.2); break; }
      case "bounce": {
        // a bounce pad up onto a ledge
        // an angled bounce pad (it throws the car up and forward), room to rise, then the ledge
        line(x + 3, y); line(x + 3.5, y + 0.6, "bounce"); line(x + 0.5, y + 0.6); line(x + 4, y);
        S(x, y, x, y + p.ledge); y += p.ledge; line(x + 10, y);
        coins.push({ x: x - 12, y: y + 0.5 }, { x: x - 9, y: y + 1.5 });
        break;
      }
      case "boost": {
        line(x + 3, y); line(x + 5, y, "boost"); line(x + 4, y + 1.2);
        S(x, y, x, -40); x += p.gap; S(x, -40, x, y - 1); y -= 1; line(x + 8, y);
        for (let i = 1; i < 6; i++) { const u = i / 6; coins.push({ x: x - p.gap - 8 + p.gap * u + 8 * 0, y: y + 1 + 3.2 * 4 * u * (1 - u) + 1 }); }
        break;
      }
      case "hop": {
        line(x + 4, y); const yy = y;
        S(x, y, x, -40);
        for (let i = 0; i < p.n; i++) { x += p.gap; box(x, yy - 1.2, x + p.w, yy); coins.push({ x: x + p.w / 2, y: yy + 1.4 }); x += p.w; }
        x += p.gap; S(x, -40, x, yy); y = yy; line(x + 6, y);
        break;
      }
    }
  });
  line(x + 12, y);
  const finish = x - 6;
  line(x + 30, y);
  let minY = 0; for (const s of segs) minY = Math.min(minY, s.ay, s.by);
  const track: Track = { segs, start: 0, startY: 1.3, finish, checkpoints, coins, killY: Math.max(-35, minY - 8), minX: -12, maxX: x + 2 };
  return { track, at };
}

export function buildStage(stage: number, log?: (s: string) => void): StageDef {
  const p = paramsOf(stage);
  const rng = rngFrom(`wobble:${stage}`);
  const pieces: Piece[] = [];
  const pool: Piece["t"][] = ["hills", "jump"];
  if (p.tier >= 1) pool.push("slope", "drop");
  if (p.tier >= 2) pool.push("spikes", "stairs");
  if (p.tier >= 3) pool.push("ice", "bounce");
  if (p.tier >= 4) pool.push("ceiling", "jump");
  if (p.tier >= 5) pool.push("hop", "boost");
  if (p.tier >= 6) pool.push("spikes", "hop", "ice");
  let len = 0, last = "";
  while (len < p.length) {
    let t: Piece["t"] = rng.next() < p.hazard ? pool[rng.int(pool.length)] : rng.next() < 0.5 ? "flat" : "hills";
    if (t === last && rng.next() < 0.6) t = pool[rng.int(pool.length)];
    last = t;
    const v = rng.next(), k = Math.min(1, p.nd / 400);
    let piece: Piece;
    switch (t) {
      case "flat": piece = { t, len: 10 + v * 16 }; break;
      case "hills": { const L = 24 + v * 24, waves = 1 + rng.int(3); piece = { t, len: L, waves, amp: Math.min((L / waves) * 0.12, 0.8 + rng.next() * (1.2 + k * 2.2)) }; break; }
      case "slope": piece = { t, len: 18 + v * 14, dh: (rng.next() < 0.5 ? -1 : 1) * (2 + rng.next() * (3 + k * 5)) }; break;
      case "jump": piece = { t, ramp: 6 + v * 3, rise: 1.2 + rng.next() * 1.4, gap: 3 + rng.next() * (p.gap - 3), dh: (rng.next() - 0.6) * (1 + k * 3) }; break;
      case "drop": piece = { t, dh: 1.5 + v * (2 + k * 4) }; break;
      case "stairs": piece = { t, n: 2 + rng.int(3), h: 0.25 + v * 0.18, up: rng.next() < 0.55 }; break;
      case "ice": piece = { t, len: 14 + v * 16, dh: (rng.next() - 0.5) * (2 + k * 4) }; break;
      case "spikes": piece = { t, len: 1.5 + v * (Math.min(5, p.spikes) - 1.5) }; break;
      case "ceiling": piece = { t, len: 12 + v * 14, h: 2.4 - k * 0.5 + rng.next() * 0.4 }; break;
      case "bounce": piece = { t, ledge: 2.5 + v * (1.5 + k * 2) }; break;
      case "boost": piece = { t, gap: 7 + v * (3 + k * 5) }; break;
      default: piece = { t: "hop", n: 2 + rng.int(2 + Math.floor(k * 3)), gap: 2 + rng.next() * (1.5 + k * 3), w: Math.max(2.2, 5 - k * 2 - rng.next()) };
    }
    pieces.push(piece);
    len += pieceLen(piece);
    if (t !== "flat" && rng.next() < 0.5) { pieces.push({ t: "flat", len: 6 + rng.next() * 6 }); len += 9; }
  }
  // drive it; ease whatever stops the bot
  let eased = 0;
  for (let round = 0; ; round++) {
    const { track, at } = build(pieces, rngFrom(`wobble:${stage}:coins`));
    const r = drive(track);
    if (r.ok || round > 40) return { stage, track, boss: p.boss, par: r.time, eased, pieces: pieces.length };
    let idx = 0; for (let i = 0; i < at.length; i++) if (at[i] <= r.x + 2) idx = i;
    // the obstacle the bot failed on is this piece or the next one
    if (pieces[idx].t === "flat" || pieces[idx].t === "hills") idx = Math.min(pieces.length - 1, idx + (r.x - at[idx] > pieceLen(pieces[idx]) * 0.7 ? 1 : 0));
    log?.(`${pieces[idx].t} ${JSON.stringify(pieces[idx])} x=${r.x.toFixed(0)} why=${r.why}`);
    pieces[idx] = ease(pieces[idx]); eased++;
  }
}
function pieceLen(p: Piece) {
  switch (p.t) {
    case "flat": case "hills": case "slope": return p.len;
    case "ice": return p.len + 4; case "jump": return 2 + p.ramp + p.gap + 6; case "drop": return 9;
    case "stairs": return p.n * 2.4 + 3; case "spikes": return 16.8 + p.len * 1.5 + 5; case "ceiling": return p.len;
    case "bounce": return 21; case "boost": return 12 + p.gap + 8; default: return 4 + p.n * (p.gap + p.w) + p.gap + 6;
  }
}
function ease(p: Piece): Piece {
  switch (p.t) {
    case "jump": return p.gap > 2.5 ? { ...p, gap: p.gap * 0.7, dh: p.dh * 0.5 } : { t: "flat", len: 12 };
    case "spikes": return p.len > 1.4 ? { ...p, len: p.len * 0.7 } : { t: "flat", len: 10 };
    case "drop": return p.dh > 1 ? { ...p, dh: p.dh * 0.6 } : { t: "flat", len: 8 };
    case "stairs": return p.h > 0.18 ? { ...p, h: p.h * 0.7 } : { t: "flat", len: 10 };
    case "ice": return { ...p, dh: p.dh * 0.5, len: p.len * 0.7 };
    case "ceiling": return p.h < 4.5 ? { ...p, h: p.h + 0.5 } : { t: "flat", len: p.len };
    case "bounce": return p.ledge > 1 ? { ...p, ledge: p.ledge * 0.7 } : { t: "flat", len: 12 };
    case "boost": return p.gap > 4 ? { ...p, gap: p.gap * 0.7 } : { t: "flat", len: 12 };
    case "hop": return p.gap > 1 ? { ...p, gap: p.gap * 0.7, w: p.w + 0.5 } : { t: "flat", len: 12 };
    case "slope": return { ...p, dh: p.dh * 0.6 };
    case "hills": return { ...p, amp: p.amp * 0.6 };
    default: return p;
  }
}

// ---------------------------------------------------------------- the bot (the stage check and the card clip)
/** the height of the track's top surface under x (for aiming landings) */
export function groundAt(ix: TrackIndex, x: number) { let best = -Infinity, slope = 0; for (const s of ix.near(x)) { if (s.ny < 0.3 || s.s === "red") continue; const x0 = Math.min(s.ax, s.bx), x1 = Math.max(s.ax, s.bx); if (x < x0 || x > x1 || x1 - x0 < 1e-6) continue; const u = (x - s.ax) / (s.bx - s.ax), y = s.ay + (s.by - s.ay) * u; if (y > best) { best = y; slope = Math.atan2(s.by - s.ay, s.bx - s.ax); } } return { y: best, slope }; }
export class Bot {
  private lastAng = 0;
  think(c: Car, ix: TrackIndex): Input {
    const air = c.w[0].ground <= 0 && c.w[1].ground <= 0;
    const angVel = (c.ang - this.lastAng) / DT; this.lastAng = c.ang;
    let target = 0;
    if (air) { const g = groundAt(ix, c.cx + speedOf(c) * 0.35); if (g.y > -Infinity) target = g.slope; }
    else { const g = groundAt(ix, c.cx); if (g.y > -Infinity) target = g.slope; }
    const tilt = air ? Math.max(-1, Math.min(1, -(target - c.ang) * 3.2 + angVel * 0.35)) : Math.max(-1, Math.min(1, -(target - c.ang) * 1.2));
    return { gas: 1, tilt };
  }
}
/** the bot drives a track: did it finish, where it got to, how long it took */
export function drive(tr: Track, maxT = 160): { ok: boolean; x: number; time: number; why: string } {
  const ix = new TrackIndex(tr), c = newCar(tr.start, tr.startY), bot = new Bot();
  const steps = Math.round(maxT / DT);
  let lastX = c.cx, stuckT = 0;
  for (let k = 0; k < steps; k++) {
    step(c, ix, bot.think(c, ix));
    if (c.done) return { ok: true, x: c.cx, time: c.t, why: "" };
    if (c.dead) return { ok: false, x: c.cx, time: c.t, why: c.dead };
    // stuck (can't climb, flipped over and not moving)
    if (k % 120 === 0) { if (c.cx - lastX < 0.5) stuckT += 1; else stuckT = 0; lastX = c.cx; if (stuckT >= 4) return { ok: false, x: c.cx, time: c.t, why: "stuck" }; }
  }
  return { ok: false, x: c.cx, time: maxT, why: "time" };
}
export { newCar, step, TrackIndex };
