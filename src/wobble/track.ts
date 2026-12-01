// Wobble Wheels stages. 1000 designed stages (20 worlds × 50), then endless remixes; stage n is built from its number.
// Built to be HARD — tougher than the jelly-car games it's inspired by — and to get harder every single stage.
//
//   • A stage is a long track stitched from PIECES, back to back with fewer and fewer breathers: slabs floating over red
//     lava (narrow, at different heights, later under a red roof), kicker jumps over lava pits (later landing past red
//     spikes), spike strips, step-downs, stairs, ice that runs off a lip into a pit, bounce pads up onto short ledges that
//     drop straight into the next pit, boost launches over long gaps, and red ceilings over bumpy road.
//   • Stage 1 already has lava gaps; every piece is in play by stage 25; gaps, spikes, slab widths and heights keep
//     tightening up to stage 250 and beyond. Landing on the roof is a crash. Checkpoints thin out (every 6 pieces at
//     the start, every 12 late on; boss stages even fewer).
//   • THE CHECK: a bot drives every stage before you do (full gas, easing off under ceilings, tipping the car in the
//     air to land on the slope). Where it can't get through, the piece in its way is eased just enough — every stage
//     can be finished, but only just.
import { rngFrom } from "../sudoku/rng";
import { cloneCar, DT, newCar, seg, speedOf, step, TrackIndex, type Car, type Input, type Seg, type Surface, type Track } from "./physics";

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
  const cp = nd < 20 ? 6 : nd < 100 ? 8 : nd < 400 ? 10 : 12;
  return {
    n, nd, pass, boss,
    length: Math.min(1100, 360 + nd * 0.9 + (boss ? 200 : 0)),
    hazard: Math.min(0.95, 0.55 + nd / 250),                // share of pieces that are obstacles
    rest: Math.max(0.06, 0.45 - nd / 220),                 // chance of a breather after an obstacle
    gap: Math.min(12, 5 + nd / 30),                         // widest jump gap
    spikes: Math.min(6.5, 2.2 + nd / 60),                   // longest spike strip
    k: Math.min(1, nd / 250),                               // how mean every piece is (0 … 1)
    cpEvery: boss ? Math.round(cp * 1.4) : cp,              // pieces between checkpoints
    tier: nd < 2 ? 0 : nd < 4 ? 1 : nd < 6 ? 2 : nd < 9 ? 3 : nd < 13 ? 4 : nd < 18 ? 5 : nd < 25 ? 6 : 7,
  };
}

export type Piece =
  | { t: "flat"; len: number } | { t: "hills"; len: number; amp: number; waves: number } | { t: "slope"; len: number; dh: number }
  | { t: "jump"; ramp: number; rise: number; gap: number; dh: number; spike: number } | { t: "drop"; dh: number }
  | { t: "stairs"; n: number; h: number; up: boolean } | { t: "ice"; len: number; dh: number; gap: number }
  | { t: "spikes"; len: number } | { t: "ceiling"; len: number; h: number; amp: number }
  | { t: "bounce"; ledge: number; after: number } | { t: "boost"; gap: number }
  | { t: "hop"; gap: number; w: number; dy: number[]; roof: number };

export interface StageDef { stage: number; track: Track; boss: boolean; par: number; eased: number; pieces: number; ok: boolean }

export function build(pieces: Piece[], rng: ReturnType<typeof rngFrom>, cpEvery = 6): { track: Track; at: number[] } {
  const segs: Seg[] = [], at: number[] = [], coins: { x: number; y: number }[] = [], checkpoints: number[] = [];
  let x = -10, y = 0;
  const S = (ax: number, ay: number, bx: number, by: number, s: Surface = "ground") => segs.push(seg(ax, ay, bx, by, s));
  const line = (x2: number, y2: number, s: Surface = "ground") => { S(x, y, x2, y2, s); x = x2; y = y2; };
  const coinRow = (x0: number, x1: number, f: (x: number) => number, step = 2.2) => { for (let cx = x0; cx <= x1; cx += step) coins.push({ x: cx, y: f(cx) + 1.4 }); };
  const box = (x0: number, y0: number, x1: number, y1: number, s: Surface = "ground") => { S(x0, y1, x1, y1, s); S(x1, y1, x1, y0, s); S(x1, y0, x0, y0, s); S(x0, y0, x0, y1, s); };
  // a pit: the edge drops away, a red lava floor waits below, the far wall rises to landY
  const pit = (w: number, landY: number) => {
    const x0 = x, floor = Math.min(y, landY) - 4.5;
    S(x, y, x, floor - 0.5); box(x0, floor - 0.5, x0 + w, floor, "red");
    x += w; S(x, floor - 0.5, x, landY); y = landY;
  };
  line(14, 0);
  pieces.forEach((p, k) => {
    at.push(x);
    if (k > 0 && k % cpEvery === 0) checkpoints.push(x + 1);
    switch (p.t) {
      case "flat": { const x0 = x; line(x + p.len, y); if (rng.next() < 0.6) coinRow(x0 + 3, x - 3, () => y); break; }
      case "hills": {
        const x0 = x, y0 = y, steps = Math.ceil(p.len / 1.2);
        for (let i = 1; i <= steps; i++) { const u = i / steps; line(x0 + p.len * u, y0 + Math.sin(u * Math.PI * 2 * p.waves) * p.amp * Math.sin(u * Math.PI)); }
        coinRow(x0 + 2, x0 + p.len - 2, (cx) => { const u = (cx - x0) / p.len; return y0 + Math.sin(u * Math.PI * 2 * p.waves) * p.amp * Math.sin(u * Math.PI); }, 3);
        break;
      }
      case "slope": { const x0 = x, y0 = y, steps = Math.ceil(p.len / 1.5); for (let i = 1; i <= steps; i++) { const u = i / steps; line(x0 + p.len * u, y0 + p.dh * (0.5 - 0.5 * Math.cos(u * Math.PI))); } break; }
      case "ice": {
        // a slippery stretch (up or down), and later on it runs straight off a lip into a pit
        const x0 = x, y0 = y, steps = Math.ceil(p.len / 2); for (let i = 1; i <= steps; i++) { const u = i / steps; line(x0 + p.len * u, y0 + p.dh * u, "ice"); }
        if (p.gap > 0) { line(x + 1.5, y + 0.5, "ice"); const lipY = y; pit(p.gap, lipY - 0.8); for (let i = 1; i < 5; i++) { const u = i / 5; coins.push({ x: x - p.gap + p.gap * u, y: lipY + 1.6 * 4 * u * (1 - u) + 1 }); } }
        line(x + 4, y);
        break;
      }
      case "jump": {
        // a kicker ramp, a lava pit, a landing (lower or higher) — later with spikes right where you'd touch down
        line(x + 2, y);
        const x0 = x, y0 = y, steps = 6;
        for (let i = 1; i <= steps; i++) { const u = i / steps; line(x0 + p.ramp * u, y0 + p.rise * u * u); }
        const lipX = x, lipY = y;
        pit(p.gap, y0 + p.dh);
        const peak = lipY + 2 + p.gap * 0.12;
        for (let i = 1; i < 6; i++) { const u = i / 6; coins.push({ x: lipX + p.gap * u, y: lipY + (peak - lipY) * 4 * u * (1 - u) + 1.2 }); }
        if (p.spike > 0) { box(x + 0.2, y, x + 0.2 + p.spike, y + 0.35, "red"); line(x + p.spike + 6, y); } else line(x + 6, y);
        break;
      }
      case "drop": { line(x + 3, y); S(x, y, x, y - p.dh); y -= p.dh; line(x + 6, y); break; }
      case "stairs": { for (let i = 0; i < p.n; i++) { const ny = y + (p.up ? p.h : -p.h); if (p.up) { S(x, y, x, ny); y = ny; line(x + 2.4, y); } else { line(x + 2.4, y); S(x, y, x, ny); y = ny; } } line(x + 3, y); break; }
      case "spikes": {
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
      case "ceiling": {
        // a red ceiling over the road; later the road under it is bumpy (too fast and you hit the roof)
        const x0 = x, y0 = y, steps = Math.ceil(p.len / 1.5);
        for (let i = 1; i <= steps; i++) { const u = i / steps; line(x0 + p.len * u, y0 + (p.amp ? Math.sin(u * Math.PI * 2 * Math.max(1, Math.round(p.len / 7))) * p.amp * Math.sin(u * Math.PI) : 0)); }
        box(x0 + 2, y0 + p.h + p.amp, x - 2, y0 + p.h + p.amp + 0.6, "red"); coinRow(x0 + 3, x - 3, () => y0 - 0.2 + p.amp);
        break;
      }
      case "bounce": {
        // an angled bounce pad up onto a ledge; later the ledge is short and drops straight into a pit
        line(x + 8, y); line(x + 3.5, y + 0.6, "bounce"); line(x + 0.5, y + 0.6); line(x + 4, y);
        S(x, y, x, y + p.ledge); y += p.ledge;
        coins.push({ x: x - 2, y: y + 0.5 }, { x: x + 1, y: y + 1.5 });
        if (p.after > 0) { line(x + 6, y); const top = y; pit(p.after, top - 1); } else line(x + 10, y);
        line(x + 4, y);
        break;
      }
      case "boost": {
        line(x + 3, y); line(x + 5, y, "boost"); line(x + 4, y + 1.2);
        const y0 = y; pit(p.gap, y0 - 2.2); line(x + 8, y);
        for (let i = 1; i < 6; i++) { const u = i / 6; coins.push({ x: x - 8 - p.gap + p.gap * u, y: y0 + 3.2 * 4 * u * (1 - u) + 1 }); }
        break;
      }
      case "hop": {
        // slabs floating over lava: narrow, at different heights, sometimes under a red roof
        line(x + 4, y); const yy = y, x0 = x;
        let top = yy, low = yy;
        for (const d of p.dy) low = Math.min(low, yy + d);
        S(x, y, x, low - 5);
        p.dy.forEach((d) => { x += p.gap; const py = yy + d; top = Math.max(top, py); low = Math.min(low, py); box(x, py - 1.2, x + p.w, py); coins.push({ x: x + p.w / 2, y: py + 1.4 }); x += p.w; });
        const out = yy + (p.dy[p.dy.length - 1] ?? 0);
        x += p.gap; S(x, low - 5, x, out);
        box(x0, low - 5, x, low - 4.5, "red");
        if (p.roof > 0) box(x0 + p.gap, top + p.roof, x - p.gap, top + p.roof + 0.6, "red");
        y = out; line(x + 6, y);
        break;
      }
    }
  });
  line(x + 12, y);
  const finish = x - 6;
  line(x + 30, y);
  let minY = 0; for (const s of segs) minY = Math.min(minY, s.ay, s.by);
  const track: Track = { segs, start: 0, startY: 1.3, finish, checkpoints, coins, killY: minY - 8, minX: -12, maxX: x + 2 };
  return { track, at };
}

export function buildStage(stage: number, log?: (s: string) => void): StageDef {
  const p = paramsOf(stage), k = p.k;
  const rng = rngFrom(`wobble2:${stage}`);
  const pieces: Piece[] = [];
  // stage 1 already looks like the real thing: slabs over lava. Everything is in play by stage 25.
  const pool: Piece["t"][] = ["hop", "jump"];
  if (p.tier >= 1) pool.push("hills", "drop");
  if (p.tier >= 2) pool.push("spikes", "slope");
  if (p.tier >= 3) pool.push("bounce", "stairs");
  if (p.tier >= 4) pool.push("ice", "ceiling");
  if (p.tier >= 5) pool.push("boost", "hop");
  if (p.tier >= 6) pool.push("jump", "spikes", "ice");
  if (p.tier >= 7) pool.push("bounce", "ceiling", "hop");
  let len = 0, last = "";
  while (len < p.length) {
    let t: Piece["t"] = rng.next() < p.hazard ? pool[rng.int(pool.length)] : rng.next() < 0.5 ? "flat" : "hills";
    if (t === last && rng.next() < 0.6) t = pool[rng.int(pool.length)];
    last = t;
    const v = rng.next(), r = () => rng.next();
    let piece: Piece;
    switch (t) {
      case "flat": piece = { t, len: 8 + v * (14 - k * 6) }; break;
      case "hills": { const L = 22 + v * 22, waves = 1 + rng.int(3); piece = { t, len: L, waves, amp: Math.min((L / waves) * 0.13, 0.9 + r() * (1.3 + k * 2.6)) }; break; }
      case "slope": piece = { t, len: 16 + v * 12, dh: (r() < 0.5 ? -1 : 1) * (2.5 + r() * (3 + k * 6)) }; break;
      case "jump": piece = { t, ramp: 6 + v * 3, rise: 1.2 + r() * 1.5, gap: 3.5 + r() * (p.gap - 3.5), dh: (r() - 0.55) * (1.2 + k * 4), spike: p.nd > 20 && r() < 0.25 + k * 0.35 ? 1 + r() * (1 + k * 3) : 0 }; break;
      case "drop": piece = { t, dh: 1.8 + v * (2 + k * 5) }; break;
      case "stairs": piece = { t, n: 2 + rng.int(3 + Math.floor(k * 3)), h: 0.28 + v * (0.18 + k * 0.14), up: r() < 0.6 }; break;
      case "ice": piece = { t, len: 12 + v * 14, dh: (r() - 0.6) * (2 + k * 5), gap: p.nd > 15 && r() < 0.3 + k * 0.4 ? 2.5 + r() * (2 + k * 6) : 0 }; break;
      case "spikes": piece = { t, len: 1.6 + v * (p.spikes - 1.6) }; break;
      case "ceiling": piece = { t, len: 12 + v * 14, h: 2.3 - k * 0.45 + r() * 0.35, amp: p.nd > 30 && r() < 0.5 ? 0.15 + r() * k * 0.35 : 0 }; break;
      case "bounce": piece = { t, ledge: 2.6 + v * (1.6 + k * 2.6), after: p.nd > 12 && r() < 0.35 + k * 0.45 ? 2.5 + r() * (2 + k * 5) : 0 }; break;
      case "boost": piece = { t, gap: 8 + v * (3 + k * 7) }; break;
      default: {
        const n = 2 + rng.int(2 + Math.floor(k * 4)), dy: number[] = [];
        // each slab a little lower than the last (a step up out of a gap would be a wall), the odd one a touch higher
        let h = 0; for (let i = 0; i < n; i++) { const d = (r() - 0.72) * (0.4 + k * 1.6); h = Math.max(-4, h + (d > 0 ? Math.min(d, 0.2) : d)); dy.push(p.nd < 4 ? 0 : h); }
        piece = { t: "hop", gap: Math.min(p.gap * 0.45, 1.5 + r() * (0.9 + k * 2)), w: Math.max(2.2, 5.5 - k * 2.8 - r() * 1.1), dy, roof: p.nd > 60 && r() < 0.2 + k * 0.2 ? 2.7 + r() * 0.6 : 0 };
      }
    }
    pieces.push(piece);
    len += pieceLen(piece);
    if (t !== "flat" && rng.next() < p.rest) { pieces.push({ t: "flat", len: 5 + rng.next() * 5 }); len += 7.5; }
  }
  // drive it; ease whatever stops the bot
  let eased = 0;
  const tries = new Map<number, number>();
  // the track before a changed piece is the same as last time, so the bot picks up from where it was just before it
  let snaps: Car[] = [], from = -1;
  for (let round = 0; ; round++) {
    const { track, at } = build(pieces, rngFrom(`wobble:${stage}:coins`), p.cpEvery);
    const r = drive(track, 200, from >= 0 ? snaps[from] : undefined, at, from >= 0 ? snaps.slice(0, from + 1) : []);
    snaps = r.snaps;
    if (r.ok || round > 90) return { stage, track, boss: p.boss, par: r.ok ? r.time : 200, eased, pieces: pieces.length, ok: r.ok };
    let idx = 0; for (let i = 0; i < at.length; i++) if (at[i] <= r.x + 2) idx = i;
    // the obstacle the bot failed on is this piece or the next one
    if (pieces[idx].t === "flat" || pieces[idx].t === "hills") idx = Math.min(pieces.length - 1, idx + (r.x - at[idx] > pieceLen(pieces[idx]) * 0.7 ? 1 : 0));
    log?.(`${pieces[idx].t} ${JSON.stringify(pieces[idx])} x=${r.x.toFixed(0)} why=${r.why}`);
    const n = (tries.get(idx) ?? 0) + 1; tries.set(idx, n);
    // a piece that still beats the bot after 6 easings (or the one before it, if that's what really did it) goes flat
    let first = idx;
    if (n > 6) { pieces[idx] = { t: "flat", len: Math.min(14, pieceLen(pieces[idx])) }; if (n > 7 && idx > 0) { pieces[idx - 1] = { t: "flat", len: 10 }; first = idx - 1; } }
    else pieces[idx] = ease(pieces[idx], r.why);
    from = Math.min(first - 1, snaps.length - 1);
    eased++;
  }
}
function pieceLen(p: Piece) {
  switch (p.t) {
    case "flat": case "hills": case "slope": case "ceiling": return p.len;
    case "ice": return p.len + 4 + (p.gap ? p.gap + 1.5 : 0); case "jump": return 2 + p.ramp + p.gap + 6 + p.spike; case "drop": return 9;
    case "stairs": return p.n * 2.4 + 3; case "spikes": return 16.8 + p.len * 1.5 + 5;
    case "bounce": return 20 + (p.after ? 10 + p.after : 10); case "boost": return 12 + p.gap + 8; default: return 4 + p.dy.length * (p.gap + p.w) + p.gap + 6;
  }
}
function ease(p: Piece, why: string): Piece {
  switch (p.t) {
    case "jump": return p.spike > 0.6 ? { ...p, spike: p.spike * 0.5 < 0.6 ? 0 : p.spike * 0.5 } : p.gap > 2.5 ? { ...p, gap: p.gap * 0.72, dh: p.dh * 0.5, spike: 0 } : { t: "flat", len: 12 };
    case "spikes": return p.len > 1.4 ? { ...p, len: p.len * 0.75 } : { t: "flat", len: 10 };
    case "drop": return p.dh > 1 ? { ...p, dh: p.dh * 0.65 } : { t: "flat", len: 8 };
    case "stairs": return p.h > 0.18 ? { ...p, h: p.h * 0.75 } : { t: "flat", len: 10 };
    case "ice": return p.gap > 1.5 ? { ...p, gap: p.gap * 0.7, dh: p.dh * 0.7 } : { ...p, gap: 0, dh: p.dh * 0.5, len: p.len * 0.7 };
    case "ceiling": return p.amp > 0.05 ? { ...p, amp: p.amp * 0.5 < 0.08 ? 0 : p.amp * 0.5 } : p.h < 4.5 ? { ...p, h: p.h + 0.4 } : { t: "flat", len: p.len };
    case "bounce": return why !== "stuck" && p.after > 1.5 ? { ...p, after: p.after * 0.7 } : p.ledge > 1.2 ? { ...p, ledge: p.ledge * 0.75 } : { t: "flat", len: 12 };
    case "boost": return p.gap > 4 ? { ...p, gap: p.gap * 0.75 } : { t: "flat", len: 12 };
    case "hop": {
      if (p.roof > 0) return { ...p, roof: p.roof + 0.6 > 4.5 ? 0 : p.roof + 0.6 };
      if (p.gap > 2.6) return { ...p, gap: p.gap * 0.8 };
      const uneven = p.dy.some((d) => Math.abs(d) > 0.2);
      if (uneven) return { ...p, dy: p.dy.map((d) => d * 0.5), w: p.w + 0.4 };
      return p.gap > 1 ? { ...p, gap: p.gap * 0.75, w: p.w + 0.5 } : { t: "flat", len: 12 };
    }
    case "slope": return { ...p, dh: p.dh * 0.65 };
    case "hills": return { ...p, amp: p.amp * 0.65 };
    default: return p;
  }
}

// ---------------------------------------------------------------- the bot (the stage check and the card clip)
/** the height of the track's top surface under x (for aiming landings) */
export function groundAt(ix: TrackIndex, x: number) { let best = -Infinity, slope = 0; for (const s of ix.near(x)) { if (s.ny < 0.3 || s.s === "red") continue; const x0 = Math.min(s.ax, s.bx), x1 = Math.max(s.ax, s.bx); if (x < x0 || x > x1 || x1 - x0 < 1e-6) continue; const u = (x - s.ax) / (s.bx - s.ax), y = s.ay + (s.by - s.ay) * u; if (y > best) { best = y; slope = Math.atan2(s.by - s.ay, s.bx - s.ax); } } return { y: best, slope }; }
export class Bot {
  private lastAng = 0;
  prime(c: Car) { this.lastAng = c.ang; }
  think(c: Car, ix: TrackIndex): Input {
    const air = c.w[0].ground <= 0 && c.w[1].ground <= 0;
    const angVel = (c.ang - this.lastAng) / DT; this.lastAng = c.ang;
    let target = 0;
    if (air) { const g = groundAt(ix, c.cx + speedOf(c) * 0.35); if (g.y > -Infinity) target = g.slope; }
    else { const g = groundAt(ix, c.cx); if (g.y > -Infinity) target = g.slope; }
    const tilt = air ? Math.max(-1, Math.min(1, -(target - c.ang) * 3.2 + angVel * 0.35)) : Math.max(-1, Math.min(1, -(target - c.ang) * 1.2));
    // under a low red ceiling (or one just ahead) ease off, so the bumps don't throw the roof into it
    let gas = 1;
    for (let dx = 0; dx <= 6; dx += 3) for (const s of ix.near(c.cx + dx)) if (s.s === "red" && s.ny < -0.5 && s.ay > c.cy && s.ay < c.cy + 3.5) gas = 0.55;
    return { gas, tilt };
  }
}
/** the bot drives a track: did it finish, where it got to, how long it took */
export function drive(tr: Track, maxT = 200, from?: Car, at: number[] = [], snaps: Car[] = []): { ok: boolean; x: number; time: number; why: string; snaps: Car[] } {
  const ix = new TrackIndex(tr), c = from ? cloneCar(from) : newCar(tr.start, tr.startY), bot = new Bot();
  bot.prime(c);
  const steps = Math.round((maxT - c.t) / DT);
  let lastX = c.cx, stuckT = 0;
  for (let k = 0; k < steps; k++) {
    step(c, ix, bot.think(c, ix));
    // a snapshot of the car as it reaches each piece (a little before it, on the run-in)
    while (snaps.length < at.length && c.cx > at[snaps.length] - 3) snaps.push(cloneCar(c));
    if (c.done) return { ok: true, x: c.cx, time: c.t, why: "", snaps };
    if (c.dead) return { ok: false, x: c.cx, time: c.t, why: c.dead, snaps };
    // stuck (can't climb, flipped over and not moving)
    if (k % 120 === 0) { if (c.cx - lastX < 0.5) stuckT += 1; else stuckT = 0; lastX = c.cx; if (stuckT >= 4) return { ok: false, x: c.cx, time: c.t, why: "stuck", snaps }; }
  }
  return { ok: false, x: c.cx, time: maxT, why: "time", snaps };
}
export { newCar, step, TrackIndex };
