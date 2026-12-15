// Featherbolt Wars: the fort builder. Every fort is put together from real building pieces that stand on their own —
// huts of pillars and planks, brick towers, pyramids, stone bunkers, stilt platforms, walls, glass egg cages, gold vaults,
// cannon posts, airships under balloons, trestle bridges over a gorge and the boss machines — in the land's materials,
// on rock ledges and hills, with Snatchers on every floor, coin and heart balloons, power crates and TNT. The difficulty
// grows the forts (more modules, taller towers, stone and metal instead of wood and glass, tougher Snatchers) and the
// flock you get to knock them down. Pure data (the game turns pieces into bodies and meshes), seeded: the same fort
// every time you come back to it.
import { BIRDS, FOES, LANDS, MATS, birdsAt, type BirdId, type BossDef, type FoeId, type Land, type Mat, type Mission } from "./data";
import { World, STATIC, KINEMATIC, type Body } from "./physics";
import { rng, type FortPlan } from "./stages";

export type Role = "block" | "foe" | "crown" | "cage" | "egg" | "gold" | "coinballoon" | "heartballoon" | "crate" | "balloon" | "gondola" | "ledge" | "boss" | "weak";
export interface Piece {
  shape: "box" | "circle"; x: number; y: number; hw: number; hh: number; r: number; a: number;
  mat: Mat; role: Role; foe: FoeId | null; fixed: boolean; kin: boolean;
  /** cage id / airship id / anything the role groups by */
  tag: number;
  /** how deep it is drawn (the world is flat, the picture isn't) */
  depth: number;
}
export interface Airship { tag: number; x: number; y: number; ax: number; ay: number; sp: number; ph: number; w: number }
export interface Blueprint {
  pieces: Piece[]; flock: BirdId[]; mission: Mission;
  /** the fort's extent (for the camera) and its highest point */
  x0: number; x1: number; top: number;
  /** a gorge in the ground (bridge forts): from, to, floor height */
  gorge: { x0: number; x1: number; floor: number } | null;
  airships: Airship[]; cages: number; gold: number; gunners: number; boss: BossDef | null;
  /** things that make this fort special, for the banner */
  feature: string;
}

const T = 0.14; // plank half-thickness
const FLOOR = 2 + 2 * T; // a hut floor: 2 m pillars and a plank

class Build {
  ps: Piece[] = []; spots: { x: number; y: number; w: number; used: boolean; inside: boolean }[] = [];
  r: () => number; d: number; land: Land; mirror: boolean;
  constructor(r: () => number, d: number, land: Land, mirror: boolean) { this.r = r; this.d = d; this.land = land; this.mirror = mirror; }
  box(x: number, yb: number, hw: number, hh: number, mat: Mat, role: Role = "block", tag = -1, depth = 0): Piece {
    const p: Piece = { shape: "box", x, y: yb + hh, hw, hh, r: Math.min(hw, hh), a: 0, mat, role, foe: null, fixed: false, kin: false, tag, depth: depth || defaultDepth(hw, hh) };
    this.ps.push(p); return p;
  }
  circle(x: number, yb: number, r: number, mat: Mat, role: Role, foe: FoeId | null = null, tag = -1): Piece {
    const p: Piece = { shape: "circle", x, y: yb + r, hw: r, hh: r, r, a: 0, mat, role, foe, fixed: false, kin: false, tag, depth: r * 2 };
    this.ps.push(p); return p;
  }
  /** a place a Snatcher could stand: x, the surface height, the free width (and whether it's under a roof) */
  spot(x: number, y: number, w: number, inside = false) { this.spots.push({ x, y, w, used: false, inside }); }
  /** the frame material (pillars, planks), the fill (cubes, walls) and the heavy one, by land and difficulty */
  mat(kind: "frame" | "fill" | "heavy"): Mat {
    const m = this.land.mats, d = this.d, x = this.r();
    if (kind === "heavy") return x < 0.25 + d * 0.5 ? (d > 0.55 && this.r() < 0.5 ? "metal" : "stone") : m[2] === "metal" || m[2] === "stone" ? m[2] : "stone";
    const tough = x < d * 0.55; // later, more stone and metal in the frames too
    if (tough) return d > 0.6 && this.r() < 0.45 ? "metal" : "stone";
    return kind === "frame" ? m[0] : m[1 + Math.floor(this.r() * 2)] === "metal" && d < 0.3 ? m[0] : m[1 + Math.floor(this.r() * 2)];
  }
}
const defaultDepth = (hw: number, hh: number) => {
  const a = Math.min(hw, hh), b = Math.max(hw, hh);
  return b < a * 1.6 ? Math.max(0.5, a * 2) : Math.min(1.25, Math.max(0.7, b * 0.55));
};

// ---------------------------------------------------------------- modules (each returns the width it used)
/** floors of two pillars and a plank, a Snatcher's room on each floor */
function hut(b: Build, x: number, y: number, floors: number, w = 2.4): number {
  const frame = b.mat("frame");
  for (let f = 0; f < floors; f++) {
    const pm = f === 0 && b.r() < 0.3 ? b.mat("heavy") : frame;
    b.box(x, y, 0.18, 1, pm); b.box(x + w, y, 0.18, 1, pm);
    if (b.r() < 0.18 + b.d * 0.2) { b.box(x + 0.52, y, 0.3, 0.3, b.mat("fill")); b.spot(x + 0.87 + (w - 1.1) / 2, y, w - 1.15, true); } // a block to hide behind
    else b.spot(x + w / 2, y, w - 0.45, true);
    b.box(x + w / 2, y + 2, w / 2 + 0.35, T, f === floors - 1 && b.r() < 0.4 ? b.mat("heavy") : frame);
    y += FLOOR;
  }
  // the roof: a little pyramid, a hat block, or a lookout
  const k = b.r();
  if (k < 0.35) { b.box(x + w / 2 - 0.47, y, 0.45, 0.45, b.mat("fill")); b.box(x + w / 2 + 0.47, y, 0.45, 0.45, b.mat("fill")); b.box(x + w / 2, y + 0.9, 0.45, 0.45, b.mat("fill")); b.spot(x + w / 2, y + 1.8, 0.8); }
  else if (k < 0.7) { b.box(x + w / 2, y, 0.9, 0.3, b.mat("fill")); b.spot(x + w / 2, y + 0.6, 1.6); }
  else b.spot(x + w / 2, y, w + 0.4);
  return w + 0.7;
}
/** a brick tower: two upright blocks and a lintel per level (an optional crown on top) */
function tower(b: Build, x: number, y: number, levels: number, crown = false): number {
  const cx = x + 1.05;
  for (let l = 0; l < levels; l++) {
    const m = l < levels / 2 ? b.mat("heavy") : b.mat("fill"), lm = b.mat("frame");
    b.box(cx - 0.7, y, 0.22, 0.6, m); b.box(cx + 0.7, y, 0.22, 0.6, m);
    b.spot(cx, y, 0.95, true);
    b.box(cx, y + 1.2, 1.05, 0.2, lm);
    y += 1.6;
  }
  if (crown) { b.box(cx, y, 0.42, 0.25, "stone"); b.box(cx, y + 0.5, 0.3, 0.3, "gold", "crown", -1, 0.6); }
  else b.spot(cx, y, 1.8);
  return 2.1;
}
function pyramid(b: Build, x: number, y: number, rows: number, s = 0.45): number {
  const m = b.mat("fill"), g = 0.03;
  for (let r = 0; r < rows; r++) for (let k = 0; k < rows - r; k++) b.box(x + s + k * (2 * s + g) + r * (s + g / 2), y + r * 2 * s, s, s, r === 0 && b.r() < 0.4 ? b.mat("heavy") : m);
  b.spot(x + s + (rows - 1) * (s + g / 2), y + rows * 2 * s, 0.9);
  return rows * (2 * s + g);
}
function bunker(b: Build, x: number, y: number): number {
  const m = b.mat("heavy");
  b.box(x + 0.4, y, 0.4, 0.55, m); b.box(x + 2.3, y, 0.4, 0.55, m);
  b.spot(x + 1.35, y, 1.1, true);
  b.box(x + 1.35, y + 1.1, 1.4, 0.22, m);
  if (b.r() < 0.6) { b.box(x + 1.35, y + 1.54, 0.4, 0.4, b.mat("fill")); b.spot(x + 0.5, y + 1.54, 0.7); b.spot(x + 2.2, y + 1.54, 0.7); }
  else b.spot(x + 1.35, y + 1.54, 2.4);
  return 2.75;
}
/** a lookout on stilts: tall pillars, a deck, two parapet blocks and a Snatcher between them */
function stilts(b: Build, x: number, y: number, h: number): number {
  const m = b.mat("frame");
  b.box(x + 0.2, y, 0.2, h / 2, m); b.box(x + 2.4, y, 0.2, h / 2, m);
  if (h > 3) { b.box(x + 1.3, y, 0.3, 0.6, b.mat("fill")); }
  b.box(x + 1.3, y + h, 1.45, T, m);
  const top = y + h + 2 * T;
  b.box(x + 0.25, top, 0.25, 0.35, b.mat("fill")); b.box(x + 2.35, top, 0.25, 0.35, b.mat("fill"));
  b.spot(x + 1.3, top, 1.5);
  return 2.9;
}
function wall(b: Build, x: number, y: number, h: number): number {
  const m = b.mat("heavy"), n = Math.max(1, Math.round(h / 1.5));
  for (let i = 0; i < n; i++) b.box(x + 0.25, y + i * 1.5, 0.25, 0.75, i === 0 ? m : b.mat("fill"));
  return 0.5;
}
/** a glass cage with a Sky Egg inside */
function cage(b: Build, x: number, y: number, tag: number): number {
  b.box(x + 0.1, y, 0.1, 0.55, "glass", "cage", tag); b.box(x + 1.1, y, 0.1, 0.55, "glass", "cage", tag);
  b.box(x + 0.6, y + 1.1, 0.62, 0.08, "glass", "cage", tag);
  b.circle(x + 0.6, y + 0.001, 0.32, "gold", "egg", null, tag);
  return 1.2;
}
/** a cage inside a hut floor, a lookout on the roof */
function cageHut(b: Build, x: number, y: number, tag: number): number {
  const m = b.mat("frame"), w = 2.6;
  b.box(x, y, 0.18, 1, m); b.box(x + w, y, 0.18, 1, m);
  cage(b, x + 0.7, y, tag);
  b.box(x + w / 2, y + 2, w / 2 + 0.35, T, m);
  b.spot(x + w / 2, y + 2 + 2 * T, w + 0.4);
  return w + 0.7;
}
/** a stone strongroom of gold bars, guards on the roof */
function vault(b: Build, x: number, y: number, n: number): number {
  const w = 0.7 + Math.ceil(n / 2) * 0.64;
  // the vault's walls toughen along the journey: plain frames early, stone (then metal) later
  const wall = b.mat("frame"); b.box(x + 0.3, y, 0.3, 0.75, wall); b.box(x + w + 0.3, y, 0.3, 0.75, b.d < 0.25 ? wall : "stone");
  for (let i = 0; i < n; i++) { const col = Math.floor(i / 2), row = i % 2; b.box(x + 0.92 + col * 0.64, y + row * 0.62, 0.3, 0.3, "gold", "gold"); }
  b.box(x + (w + 0.6) / 2, y + 1.5, (w + 0.6) / 2 + 0.1, 0.22, b.d < 0.25 ? b.mat("fill") : b.mat("heavy"));
  b.spot(x + (w + 0.6) / 2, y + 1.94, w);
  return w + 0.6;
}
/** a rock ledge (static) to build on */
function ledge(b: Build, x: number, w: number, h: number): number {
  const p = b.box(x + w / 2, 0, w / 2, h / 2, "stone", "ledge"); p.fixed = true; p.depth = 3.2;
  return h;
}

// ---------------------------------------------------------------- the fort
export function buildFort(plan: FortPlan, landI: number, stage: number, flockUp = 0, luck = 0): Blueprint {
  const land = LANDS[landI], r = rng(plan.seed), d = plan.d, m = plan.mission;
  const b = new Build(r, d, land, plan.mirror);
  let x = 21 + r() * 1.5;
  const xMax = 44;
  const gap = () => 0.7 + r() * 0.9;
  let gorge: Blueprint["gorge"] = null;
  const airships: Airship[] = [];
  let cages = 0, gold = 0, feature = "", arena = 33.5;
  // how many modules: 2 at the start, up to 6 late
  const mods = 2 + Math.round(d * 3.2 + r() * 1.2);
  const tall = (a: number, bb: number) => a + Math.floor(r() * (bb - a + 1));
  const siegeModule = (xx: number, yy = 0): number => {
    const k = r();
    if (k < 0.3) return hut(b, xx, yy, tall(1, 1 + Math.round(d * 3)));
    if (k < 0.48) return tower(b, xx, yy, tall(2, 3 + Math.round(d * 4)));
    if (k < 0.62) return pyramid(b, xx, yy, tall(3, 4 + Math.round(d * 2)));
    if (k < 0.78) return bunker(b, xx, yy);
    if (k < 0.92) return stilts(b, xx, yy, 2.4 + r() * (1.5 + d * 2.5));
    return wall(b, xx, yy, 1.5 + r() * 3) + 0.4 + hut(b, xx + 0.9, yy, 1);
  };
  const place = (fn: (xx: number, yy: number) => number, onLedge = false) => {
    if (x > xMax - 2.2) return;
    const h = onLedge ? 0.8 + r() * (1 + d * 1.6) : 0;
    const used = fn(x, h);
    if (onLedge) ledge(b, x - 0.55, used + 1.1, h);
    x += used + gap() + (onLedge ? 0.5 : 0);
  };

  switch (m) {
    case "siege": {
      for (let i = 0; i < mods; i++) place(siegeModule, r() < 0.18 + d * 0.15);
      feature = "Every Snatcher must go";
      break;
    }
    case "topple": {
      place(siegeModule);
      const lv = 4 + Math.round(d * 5 + r() * 2);
      place((xx, yy) => tower(b, xx, yy, lv, true), r() < 0.3);
      for (let i = 0; i < mods - 2; i++) place(siegeModule);
      feature = `A ${lv}-level crown tower`;
      break;
    }
    case "rescue": {
      const n = 2 + Math.round(d * 2.5 + r());
      for (let i = 0; i < n; i++) {
        const k = r();
        if (k < 0.4) place((xx, yy) => cage(b, xx, yy, cages++));
        else if (k < 0.75) place((xx, yy) => cageHut(b, xx, yy, cages++));
        else place((xx, yy) => { const w = stilts(b, xx, yy, 2.2 + r() * 2); const s = b.spots.pop()!; cage(b, s.x - 0.6, s.y, cages++); return w; });
      }
      for (let i = 0; i < mods - n; i++) place(siegeModule);
      feature = `${cages} Sky Eggs locked up`;
      break;
    }
    case "vault": {
      const n = (d < 0.2 ? 2 : 4) + Math.round(d * 4);
      place(siegeModule);
      place((xx, yy) => vault(b, xx, yy, n), r() < 0.4);
      gold = n;
      for (let i = 0; i < mods - 2; i++) place(siegeModule);
      feature = `${n} gold bars to smash`;
      break;
    }
    case "duel": {
      const n = 2 + Math.round(d * 2 + r() * 0.8);
      for (let i = 0; i < n + 1; i++) {
        place((xx, yy) => {
          const k = r(), w = k < 0.4 ? bunker(b, xx, yy) : k < 0.75 ? stilts(b, xx, yy, 2 + r() * 2.5) : tower(b, xx, yy, tall(2, 4));
          if (i < n) { const s = b.spots[b.spots.length - 1]; s.used = true; const f = b.circle(s.x, s.y + 0.002, FOES.gunner.r, "wood", "foe", "gunner"); f.depth = 1; }
          return w;
        }, r() < 0.3);
      }
      feature = `${n} cannons aimed at your nest`;
      break;
    }
    case "airship": {
      const n = 2 + Math.round(d * 2 + r() * 0.6);
      for (let i = 0; i < Math.max(1, mods - 2); i++) place(siegeModule);
      // an airship takes up its deck, its crew and its balloon: keep that box (plus room to sway) clear
      const boxes = b.ps.map((p) => [p.x - p.hw, p.x + p.hw, p.y - p.hh, p.y + p.hh]);
      // the deck (up to 1.4 each side) plus its sway (up to 1.7 sideways, 1.1 up and down) plus a little air
      const clear = (ax: number, ay: number) => boxes.every(([a0, a1, b0, b1]) => ax + 1.4 + 1.7 + 0.4 < a0 || ax - 1.4 - 1.7 - 0.4 > a1 || ay + 3.1 + 1.1 + 0.3 < b0 || ay - 0.4 - 1.1 - 0.3 > b1);
      for (let i = 0; i < n; i++) {
        let ax = 25 + (i / Math.max(1, n - 1)) * 15 + (r() - 0.5) * 2, ay = 7 + r() * 3.5 + (i % 2) * 1.6;
        for (let t = 0; t < 30 && !clear(ax, ay); t++) { ax = 24 + r() * 18; ay = 6.5 + r() * (5 + t * 0.3); }
        if (!clear(ax, ay)) ay = Math.max(...boxes.filter(([a0, a1]) => ax + 3.5 > a0 && ax - 3.5 < a1).map(([, , , b1]) => b1), 5) + 1.9; // no gap found: fly over the towers
        const w = 0.9 + r() * 0.5;
        boxes.push([ax - w - 1.7, ax + w + 1.7, ay - 1.5, ay + 4.2]); // with its own sway
        const g = b.box(ax, ay, w, 0.18, r() < 0.3 + d * 0.4 ? "metal" : "wood", "gondola", i, 1.3); g.kin = true; g.y = ay;
        b.circle(ax, ay + 2.0 - 0.95, 0.95, "glass", "balloon", null, i).kin = true;
        // one or two pilots on deck
        const crew = 1 + (w > 1.1 && r() < 0.5 + d * 0.5 ? 1 : 0);
        for (let c = 0; c < crew; c++) b.circle(ax + (crew === 1 ? 0 : (c ? 0.45 : -0.45)), ay + 0.18 + 0.003, FOES.pilot.r, "wood", "foe", "pilot");
        airships.push({ tag: i, x: ax, y: ay, ax: 0.8 + r() * 0.9, ay: 0.4 + r() * 0.7, sp: 0.25 + r() * 0.3 + d * 0.15, ph: r() * 6.28, w });
      }
      feature = `${n} airships overhead`;
      break;
    }
    case "bridge": {
      place(siegeModule);
      const gx0 = Math.max(25 + r() * 2, x + 0.2), span = 9 + Math.round(d * 4), gx1 = gx0 + span, floor = -3 * FLOOR;
      gorge = { x0: gx0, x1: gx1, floor };
      // trestles from the gorge floor up to the deck, then the deck planks end to end
      const piers = span > 10 ? 2 : 1, deckY = 0, top = 3.1, g = (span - piers * top) / (piers + 1);
      // supports: [from, to] of each surface the deck rests on (the cliffs and the trestle tops)
      const sup: [number, number][] = [[gx0 - 3, gx0]];
      for (let p = 0; p < piers; p++) {
        const left = gx0 + g * (p + 1) + top * p, px = left + 0.35;
        const n0 = b.ps.length; hut(b, px, floor, 3, 2.4); b.spots.length -= 4;
        // drop the roof hut() put on top (the trestle's top plank carries the deck)
        b.ps = b.ps.filter((q, qi) => qi < n0 || q.y + q.hh <= deckY + 0.01);
        sup.push([left, left + top]);
      }
      sup.push([gx1, gx1 + 3]);
      const deckMat = b.mat("frame");
      for (let k = 0; k < sup.length - 1; k++) {
        const a0 = sup[k][1] - 0.4, a1 = sup[k + 1][0] + 0.4;
        b.box((a0 + a1) / 2, deckY, (a1 - a0) / 2, T, deckMat);
        if (k > 0) { const [s0, s1] = sup[k]; b.box((s0 + s1) / 2, deckY, (s1 - s0) / 2 - 0.42, T, deckMat); }
      }
      // a hut right over a trestle (its pillars stand on the trestle's), Snatchers along the deck
      const deckTop = deckY + 2 * T;
      let hx0 = 1e9, hx1 = -1e9;
      if (r() < 0.6) { const hx = sup[1][0] + 0.6; hut(b, hx, deckTop, 1, 1.9); hx0 = hx - 0.9; hx1 = hx + 2.8; }
      const nd = 2 + Math.round(d * 3);
      for (let k = 0; k < nd; k++) { const sx = gx0 + 1 + (k + 0.5) * ((span - 2) / nd); if (sx < hx0 || sx > hx1) b.spot(sx, deckY + 2 * T, 1.2); }
      x = gx1 + 1.2;
      for (let i = 0; i < mods - 2; i++) place(siegeModule);
      feature = "A gorge with no bottom in sight";
      break;
    }
    case "boss": {
      place(siegeModule);
      arena = x + 3.4; x += 7.5; // the machine's arena
      for (let i = 0; i < Math.max(1, mods - 3); i++) place(siegeModule);
      feature = plan.boss ? plan.boss.name : "The boss";
      break;
    }
  }
  // ---- Snatchers on the free spots
  // the first forts of the journey teach: fewer Snatchers, and no Captains or Brutes until the player has the knack
  const learn = stage === 1 ? Math.max(0, 1 - plan.i / 6) : stage === 2 ? 0.35 : 0;
  const foeCount = Math.round(2 + d * 9 + (m === "siege" ? 2 + d * 4 : m === "bridge" ? 1 : 0) + r() * 2 - learn * 3);
  const spots = b.spots.filter((s) => !s.used).sort(() => r() - 0.5);
  let placed = 0;
  const want = m === "duel" || m === "airship" ? Math.round(foeCount * 0.5) : m === "boss" ? 2 + Math.round(d * 4) : foeCount;
  for (const s of spots) {
    if (placed >= want) break;
    const id = learn > 0.5 ? (r() < 0.3 && !s.inside ? "scout" : "grunt") : foeFor(r, d, s.inside, s.w, m);
    const f = FOES[id];
    if (f.r * 2 > s.w + 0.05) continue;
    s.used = true;
    // a second one on wide floors (each in its own half)
    const id2 = learn > 0.5 ? "grunt" : foeFor(r, d, s.inside, s.w / 2 - 0.05, m), two = placed + 1 < want && r() < 0.55 && s.w / 2 - 0.06 >= Math.max(f.r, FOES[id2].r) * 2;
    if (two) { b.circle(s.x - s.w / 4, s.y + 0.002, f.r, "wood", "foe", id); b.circle(s.x + s.w / 4, s.y + 0.002, FOES[id2].r, "wood", "foe", id2); placed += 2; }
    else { b.circle(s.x, s.y + 0.002, f.r, "wood", "foe", id); placed++; }
  }
  // the boss machine
  if (m === "boss" && plan.boss) {
    const bd = plan.boss, bx = arena, by = bd.move === "hover" ? 5.5 : bd.h / 2;
    const hull = b.box(bx, by - bd.h / 2, bd.w / 2, bd.h / 2, "metal", "boss", 0, 2.2); hull.kin = true;
    // the glowing cockpit dome bulges out of the top front corner: a clean shot or a lob can reach it
    const wk = b.circle(bx - bd.w / 2 + 0.35, by + bd.h / 2 - 0.1 - 0.55, 0.55, "glass", "weak", null, 0); wk.kin = true;
  }
  // ---- extras: TNT, power crates, coin and heart balloons
  const free = b.spots.filter((s) => !s.used);
  if (d > 0.08 && free.length && r() < 0.35 + d * 0.5) { const s = free.splice(Math.floor(r() * free.length), 1)[0]; s.used = true; b.box(s.x, s.y, 0.36, 0.36, "tnt"); }
  if (free.length && r() < 0.35 + luck * 0.05) { const s = free.splice(Math.floor(r() * free.length), 1)[0]; s.used = true; b.box(s.x, s.y, 0.34, 0.34, "wood", "crate"); }
  const top = Math.max(4, ...b.ps.filter((p) => p.role !== "balloon" && p.role !== "gondola").map((p) => p.y + p.hh));
  // balloons float in clear air (never inside a tower or on an airship's deck)
  const airAt = (rad: number, y0: number, y1: number): [number, number] => {
    let bx = 0, by = 0;
    for (let t = 0; t < 40; t++) {
      bx = 23 + r() * 18; by = y0 + r() * (y1 - y0) + t * 0.15;
      if (b.ps.every((p) => Math.abs(p.x - bx) > p.hw + rad + 0.5 || Math.abs(p.y - by) > p.hh + rad + (p.role === "gondola" ? 1.6 : 0.5))) break;
    }
    return [bx, by];
  };
  const coins = 1 + Math.round(r() * (1.5 + luck * 0.25));
  for (let i = 0; i < coins; i++) { const [bx, by] = airAt(0.42, top + 1.2, top + 3.7); b.circle(bx, by - 0.42, 0.42, "glass", "coinballoon").kin = true; }
  if (r() < 0.16 + luck * 0.02) { const [bx, by] = airAt(0.45, top + 2, top + 4); b.circle(bx, by - 0.45, 0.45, "glass", "heartballoon").kin = true; }
  // ---- mirror (remixes): flip the fort around its middle
  const solid = b.ps.filter((p) => !p.kin || p.role === "boss");
  const fx0 = Math.min(...solid.map((p) => p.x - p.hw)) - 0.3, fx1 = Math.max(...solid.map((p) => p.x + p.hw)) + 0.3;
  if (plan.mirror && m !== "bridge" && m !== "boss") { const c = (fx0 + fx1) / 2; for (const p of b.ps) p.x = 2 * c - p.x; for (const a of airships) a.x = 2 * c - a.x; }
  // ---- the flock
  const foes = b.ps.filter((p) => p.role === "foe").length;
  const tough = b.ps.filter((p) => p.mat === "stone" || p.mat === "metal").length;
  let n = Math.round(2.6 + foes * 0.34 + tough * 0.045 + (m === "boss" ? 3 : m === "airship" ? 1 + airships.length * 0.6 : m === "rescue" ? 0.6 + cages * 0.5 : m === "vault" ? 0.5 + gold * 0.3 : 0) + d * 1.2);
  // early stages give a spare bird while players learn the sling (a lost fort costs a heart)
  n = Math.max(3, Math.min(10, n + Math.round(learn + (stage <= 12 ? 1 : stage <= 40 ? 0.5 : 0)))) + flockUp;
  const flock = flockFor(r, stage, n, m);
  return { pieces: b.ps, flock, mission: m, x0: Math.min(fx0, 20), x1: Math.max(fx1, gorge ? gorge.x1 + 1 : 0, 30), top, gorge, airships, cages, gold, gunners: b.ps.filter((p) => p.foe === "gunner").length, boss: plan.boss, feature };
}
function foeFor(r: () => number, d: number, inside: boolean, w: number, m: Mission): FoeId {
  const k = r();
  if (m === "boss" && k < 0.35) return "chief";
  if (k < 0.12 + d * 0.25 && w > 1.1) return "brute";
  if (k < 0.24 + d * 0.3) return "captain";
  if (!inside && k < 0.5) return "scout";
  return "grunt";
}
/** the birds for a fort: the newest friend gets a turn, everyone else in a lively mix */
function flockFor(r: () => number, stage: number, n: number, m: Mission): BirdId[] {
  const have = birdsAt(stage).map((b) => b.id);
  const newest = have[have.length - 1];
  const out: BirdId[] = [];
  // a new bird is showcased right after it joins
  const fresh = BIRDS.find((b) => b.id === newest)!.unlock;
  for (let i = 0; i < n; i++) {
    let id: BirdId;
    if (stage - fresh < 3 && i % 2 === 1) id = newest;
    else if (i === 0) id = have.length > 1 && r() < 0.5 ? have[1 + Math.floor(r() * (have.length - 1))] : "pip";
    else id = have[Math.floor(r() * have.length)];
    if (m === "airship" && id === "boomba" && r() < 0.5) id = "pip";
    out.push(id);
  }
  return out;
}

// ---------------------------------------------------------------- into the physics world
export const ROLE_ID: Record<Role, number> = { block: 0, foe: 1, crown: 2, cage: 3, egg: 4, gold: 5, coinballoon: 6, heartballoon: 7, crate: 8, balloon: 9, gondola: 10, ledge: 11, boss: 12, weak: 13 };
/** the valley floor (with the gorge cut out of it on bridge forts) */
export function makeGround(w: World, bp: Blueprint): Body[] {
  const out: Body[] = [];
  const slab = (x0: number, x1: number, top: number) => { const g = w.add(); w.setType(g, STATIC); w.box(g, (x1 - x0) / 2, 4, 1); w.place(g, (x0 + x1) / 2, top - 4); g.fric = 0.85; g.rest = 0.05; g.role = ROLE_ID.ledge; g.mat = 99; out.push(g); };
  if (bp.gorge) { slab(-90, bp.gorge.x0, 0); slab(bp.gorge.x1, 160, 0); slab(bp.gorge.x0, bp.gorge.x1, bp.gorge.floor); }
  else slab(-90, 160, 0);
  return out;
}
const MAT_ID: Record<Mat, number> = { wood: 0, glass: 1, ice: 2, stone: 3, metal: 4, tnt: 5, gold: 6 };
export const MAT_OF = ["wood", "glass", "ice", "stone", "metal", "tnt", "gold"] as Mat[];
/** one body per piece (same order), with hit points from its material and size, tougher as the stages go on */
export function spawnPieces(w: World, bp: Blueprint, d: number): Body[] {
  const out: Body[] = [];
  bp.pieces.forEach((p, i) => {
    const b = w.add(), md = MATS[p.mat];
    let dens = md.density;
    if (p.role === "foe") dens = 0.55; else if (p.role === "egg") dens = 2.5; else if (p.role === "boss" || p.role === "weak") dens = 3;
    if (p.shape === "box") w.box(b, p.hw, p.hh, dens); else w.circle(b, p.r, dens);
    if (p.fixed) w.setType(b, STATIC); else if (p.kin) w.setType(b, KINEMATIC);
    w.place(b, p.x, p.y, p.a);
    b.fric = p.role === "foe" ? 0.7 : md.fric; b.rest = md.rest; b.mat = MAT_ID[p.mat]; b.role = ROLE_ID[p.role]; b.ref = i;
    if (p.role === "foe") { b.adamp = 2.5; b.hp = b.maxHp = FOES[p.foe!].hp * (1 + d * 1.7); }
    else if (p.role === "egg") { b.adamp = 3; b.hp = b.maxHp = 1e9; }
    else if (p.role === "ledge" || p.role === "boss" || p.role === "weak" || p.role === "balloon" || p.role === "coinballoon" || p.role === "heartballoon") b.hp = b.maxHp = p.role === "balloon" ? 0.8 : p.role === "coinballoon" || p.role === "heartballoon" ? 0.2 : 1e9;
    else b.hp = b.maxHp = md.hp * (4 * p.hw * p.hh + 0.35) * (1 + d * 0.65);
    if (p.role === "gondola") b.hp = b.maxHp = 1e9;
    out.push(b);
  });
  return out;
}
