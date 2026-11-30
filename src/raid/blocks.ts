// Blockfire Raiders' blocks and their pixel textures. Every block is a 16x16-pixel tile set (top, side, bottom) painted
// here from the world's palette, so each world gets its own look with no image files: turf, soil, sand, clay and
// gravel; stone, cobble, hard granite and glassy obsidian; logs, planks, bricks, marble, sandstone, roofs and windows
// for the buildings; crates, barrels, pots and hay to blast apart for loot; iron plates; glowing crystals and lamps;
// boom barrels. The raid adds its own: monster nests (pulsing purple growths that keep hatching monsters until they're
// destroyed), the energy gates that seal each zone until its target is done, fortified ramparts around every zone, the
// beacon core you defend, iron cages that hold captives, and the rift: the glowing tear in the world the monsters
// pour out of, sealed at the end of a raid.
//
// Weapons hurt each material by their damage class (see BLOCK_DMG): bullets chew through soft ground, wood, glass and
// stone but only chip granite and bounce off iron; heavy rounds and beams cut deeper; flames burn wood, leaves and hay;
// blasts (grenades, rockets, boom barrels) wreck almost anything. Ramparts, gates, cores, cages and bedrock never break.
import type { World } from "./worlds";
import { makeRng, mix, rgb, shade } from "./util";

export const B = {
  AIR: 0, BEDROCK: 1, TOP: 2, SOIL: 3, SAND: 4, CLAY: 5, GRAVEL: 6, STONE: 7, COBBLE: 8, GRANITE: 9, OBSIDIAN: 10,
  LOG: 11, PLANK: 12, LEAVES: 13, LEAVES2: 14, BRICK: 15, MARBLE: 16, SANDSTONE: 17, ROOF: 18, WINDOW: 19, METAL: 20,
  VAULT: 21, CRATE: 22, BARREL: 23, POT: 24, HAY: 25, ACCENT: 26, ACCENT2: 27, PATH: 28, CRYSTAL: 29, LAMP: 30,
  ICE: 31, BOOM: 32, GRAND: 33, URN: 34, CACTUS: 35, GILDED: 36,
  NEST: 37, GATE: 38, CORE: 39, CAGE: 40, RAMPART: 41, RIFT: 42, COUNT: 43,
} as const;
type B = number;
export type Mat = "soft" | "leaf" | "glass" | "wood" | "stone" | "hard" | "metal" | "vault" | "urn" | "grand" | "nest" | "bedrock";

interface BlockDef { hp: number; mat: Mat; tiles: [number, number, number]; glow?: boolean; name: string }
const T = {
  topTop: 0, topSide: 1, soil: 2, sand: 3, clay: 4, gravel: 5, stone: 6, cobble: 7,
  granite: 8, obsidian: 9, bark: 10, ring: 11, plank: 12, leaves: 13, leaves2: 14, brick: 15,
  marble: 16, marbleTop: 17, sandstone: 18, roof: 19, window: 20, metal: 21, vault: 22, vaultTop: 23,
  crateSide: 24, crateTop: 25, barrelSide: 26, barrelTop: 27, potSide: 28, potTop: 29, hayTop: 30, haySide: 31,
  accent: 32, accent2: 33, path: 34, crystal: 35, lamp: 36, bedrock: 37, ice: 38, boomSide: 39,
  boomTop: 40, grandSide: 41, grandTop: 42, urnSide: 43, urnTop: 44, cactusSide: 45, cactusTop: 46, gilded: 47,
  nestSide: 48, nestTop: 49, gate: 50, coreSide: 51, coreTop: 52, cage: 53, rampart: 54, rift: 55,
} as const;
export const ATLAS_COLS = 8, ATLAS_ROWS = 7, TILE = 16;

export const BLOCKS: BlockDef[] = [];
const def = (id: B, d: BlockDef) => { BLOCKS[id] = d; };
def(B.AIR, { hp: 0, mat: "soft", tiles: [0, 0, 0], name: "air" });
def(B.BEDROCK, { hp: 255, mat: "bedrock", tiles: [T.bedrock, T.bedrock, T.bedrock], name: "bedrock" });
def(B.TOP, { hp: 4, mat: "soft", tiles: [T.topTop, T.topSide, T.soil], name: "turf" });
def(B.SOIL, { hp: 4, mat: "soft", tiles: [T.soil, T.soil, T.soil], name: "soil" });
def(B.SAND, { hp: 3, mat: "soft", tiles: [T.sand, T.sand, T.sand], name: "sand" });
def(B.CLAY, { hp: 5, mat: "soft", tiles: [T.clay, T.clay, T.clay], name: "clay" });
def(B.GRAVEL, { hp: 5, mat: "soft", tiles: [T.gravel, T.gravel, T.gravel], name: "gravel" });
def(B.STONE, { hp: 12, mat: "stone", tiles: [T.stone, T.stone, T.stone], name: "stone" });
def(B.COBBLE, { hp: 12, mat: "stone", tiles: [T.cobble, T.cobble, T.cobble], name: "cobblestone" });
def(B.GRANITE, { hp: 24, mat: "hard", tiles: [T.granite, T.granite, T.granite], name: "granite" });
def(B.OBSIDIAN, { hp: 36, mat: "hard", tiles: [T.obsidian, T.obsidian, T.obsidian], name: "obsidian" });
def(B.LOG, { hp: 8, mat: "wood", tiles: [T.ring, T.bark, T.ring], name: "log" });
def(B.PLANK, { hp: 7, mat: "wood", tiles: [T.plank, T.plank, T.plank], name: "planks" });
def(B.LEAVES, { hp: 2, mat: "leaf", tiles: [T.leaves, T.leaves, T.leaves], name: "leaves" });
def(B.LEAVES2, { hp: 2, mat: "leaf", tiles: [T.leaves2, T.leaves2, T.leaves2], name: "leaves" });
def(B.BRICK, { hp: 12, mat: "stone", tiles: [T.brick, T.brick, T.brick], name: "brick" });
def(B.MARBLE, { hp: 14, mat: "stone", tiles: [T.marbleTop, T.marble, T.marbleTop], name: "marble" });
def(B.SANDSTONE, { hp: 10, mat: "stone", tiles: [T.sandstone, T.sandstone, T.sandstone], name: "sandstone" });
def(B.ROOF, { hp: 7, mat: "wood", tiles: [T.roof, T.roof, T.plank], name: "roof" });
def(B.WINDOW, { hp: 2, mat: "glass", tiles: [T.metal, T.window, T.metal], name: "window" });
def(B.METAL, { hp: 40, mat: "metal", tiles: [T.metal, T.metal, T.metal], name: "iron" });
def(B.VAULT, { hp: 90, mat: "vault", tiles: [T.vaultTop, T.vault, T.vaultTop], name: "vault steel", glow: false });
def(B.CRATE, { hp: 6, mat: "wood", tiles: [T.crateTop, T.crateSide, T.crateTop], name: "crate" });
def(B.BARREL, { hp: 7, mat: "wood", tiles: [T.barrelTop, T.barrelSide, T.barrelTop], name: "barrel" });
def(B.POT, { hp: 3, mat: "soft", tiles: [T.potTop, T.potSide, T.potTop], name: "pot" });
def(B.HAY, { hp: 3, mat: "soft", tiles: [T.hayTop, T.haySide, T.hayTop], name: "hay" });
def(B.ACCENT, { hp: 4, mat: "soft", tiles: [T.accent, T.accent, T.accent], name: "cloth" });
def(B.ACCENT2, { hp: 4, mat: "soft", tiles: [T.accent2, T.accent2, T.accent2], name: "cloth" });
def(B.PATH, { hp: 10, mat: "stone", tiles: [T.path, T.soil, T.soil], name: "path" });
def(B.CRYSTAL, { hp: 6, mat: "glass", tiles: [T.crystal, T.crystal, T.crystal], glow: true, name: "crystal" });
def(B.LAMP, { hp: 3, mat: "glass", tiles: [T.lamp, T.lamp, T.lamp], glow: true, name: "lamp" });
def(B.ICE, { hp: 4, mat: "glass", tiles: [T.ice, T.ice, T.ice], name: "ice" });
def(B.BOOM, { hp: 2, mat: "wood", tiles: [T.boomTop, T.boomSide, T.boomTop], name: "boom barrel" });
def(B.GRAND, { hp: 255, mat: "grand", tiles: [T.grandTop, T.grandSide, T.grandTop], glow: true, name: "the Grand Diamond Chest" });
def(B.URN, { hp: 9, mat: "urn", tiles: [T.urnTop, T.urnSide, T.urnTop], glow: true, name: "cursed urn" });
def(B.CACTUS, { hp: 4, mat: "soft", tiles: [T.cactusTop, T.cactusSide, T.cactusTop], name: "cactus" });
def(B.GILDED, { hp: 12, mat: "stone", tiles: [T.gilded, T.gilded, T.gilded], name: "gilded stone" });
def(B.NEST, { hp: 255, mat: "nest", tiles: [T.nestTop, T.nestSide, T.nestTop], glow: true, name: "monster nest" });
def(B.GATE, { hp: 255, mat: "bedrock", tiles: [T.gate, T.gate, T.gate], glow: true, name: "energy gate" });
def(B.CORE, { hp: 255, mat: "bedrock", tiles: [T.coreTop, T.coreSide, T.coreTop], glow: true, name: "beacon core" });
def(B.CAGE, { hp: 255, mat: "bedrock", tiles: [T.cage, T.cage, T.cage], name: "iron cage" });
def(B.RAMPART, { hp: 255, mat: "bedrock", tiles: [T.rampart, T.rampart, T.rampart], name: "rampart" });
def(B.RIFT, { hp: 255, mat: "bedrock", tiles: [T.rift, T.rift, T.rift], glow: true, name: "the rift" });

export const isGlow = (id: number) => !!BLOCKS[id]?.glow;
/** windows light up at night */
export const glowsAt = (id: number, night: boolean) => isGlow(id) || (night && id === B.WINDOW);

// ------------------------------------------------------------------ what each weapon does to each material
export type DmgClass = "bullet" | "heavy" | "beam" | "flame" | "blast";
/** worn points per hit (per pellet, per beam or flame tick); 0 = it bounces off. Nests take damage through the raid
 *  (they're targets with their own health), so blocks never wear them down. */
export const BLOCK_DMG: Record<DmgClass, Record<Mat, number>> = {
  bullet: { soft: 4, leaf: 4, glass: 4, wood: 3, urn: 4, stone: 3, hard: 1, metal: 0, vault: 0, grand: 0, nest: 0, bedrock: 0 },
  heavy: { soft: 6, leaf: 6, glass: 6, wood: 5, urn: 6, stone: 5, hard: 3, metal: 1, vault: 0, grand: 0, nest: 0, bedrock: 0 },
  beam: { soft: 5, leaf: 5, glass: 6, wood: 5, urn: 5, stone: 4, hard: 3, metal: 2, vault: 1, grand: 0, nest: 0, bedrock: 0 },
  flame: { soft: 1, leaf: 6, glass: 0, wood: 4, urn: 1, stone: 0, hard: 0, metal: 0, vault: 0, grand: 0, nest: 0, bedrock: 0 },
  blast: { soft: 99, leaf: 99, glass: 99, wood: 99, urn: 99, stone: 99, hard: 60, metal: 30, vault: 10, grand: 0, nest: 0, bedrock: 0 },
};
/** blocks no weapon, blast or topple may ever remove (the raid itself opens gates and cages) */
export const solidForever = (id: number) => BLOCKS[id]?.mat === "bedrock" || id === B.NEST;

// ------------------------------------------------------------------ painting the atlas
type Px = (x: number, y: number) => string;
interface Painter { ctx: CanvasRenderingContext2D; ox: number; oy: number }
function tile(p: Painter, f: Px) {
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) { p.ctx.fillStyle = f(x, y); p.ctx.fillRect(p.ox + x, p.oy + y, 1, 1); }
}

/** paint every tile for a world; returns the canvas and each block's average colour (for debris) */
export function paintAtlas(w: World, night: boolean) {
  const cv = document.createElement("canvas");
  cv.width = ATLAS_COLS * TILE; cv.height = ATLAS_ROWS * TILE;
  const ctx = cv.getContext("2d")!;
  const P = w.pal;
  const r = makeRng(w.seed);
  const at = (i: number): Painter => ({ ctx, ox: (i % ATLAS_COLS) * TILE, oy: Math.floor(i / ATLAS_COLS) * TILE });
  const grain = (base: string, amt: number, dens = 0.45) => () => { const v = r(); return v < dens ? shade(base, (r() - 0.5) * amt * 2) : base; };

  // ---- the ground top
  const topPx: Px = (x, y) => {
    const v = r();
    switch (w.topKind) {
      case "sand": return v < 0.35 ? shade(P.top, (r() - 0.5) * 0.18) : v < 0.4 ? shade(P.top, -0.16) : P.top;
      case "snow": return v < 0.25 ? mix(P.top, "#BFD8FF", 0.35) : v < 0.3 ? "#ffffff" : P.top;
      case "metal": return x === 0 || y === 0 ? shade(P.top, 0.18) : x === 15 || y === 15 ? shade(P.top, -0.25) : (x === 2 || x === 13) && (y === 2 || y === 13) ? shade(P.top, -0.35) : v < 0.2 ? shade(P.top, (r() - 0.5) * 0.08) : P.top;
      case "candy": return v < 0.06 ? ["#FF6FA8", "#7FE3FF", "#FFE45C", "#9BFF7A"][Math.floor(r() * 4)] : v < 0.35 ? shade(P.top, 0.06) : P.top;
      case "neon": return x % 8 === 0 || y % 8 === 0 ? P.accent : v < 0.2 ? shade(P.top, 0.05) : P.top;
      case "rock": return v < 0.5 ? shade(P.top, (r() - 0.5) * 0.3) : P.top;
      case "ash": return v < 0.08 ? "#FF7A2A" : v < 0.45 ? shade(P.top, (r() - 0.5) * 0.25) : P.top;
      case "moss": return v < 0.2 ? shade(P.top, 0.14) : v < 0.4 ? shade(P.top, -0.14) : v < 0.43 ? "#FFE8A8" : P.top;
      case "cloud": return v < 0.3 ? shade(P.top, -0.05) : P.top;
      default: return v < 0.3 ? shade(P.top, 0.12) : v < 0.55 ? shade(P.top, -0.1) : v < 0.58 ? mix(P.top, "#ffffff", 0.35) : P.top;
    }
  };
  tile(at(T.topTop), topPx);
  const fringe = Array.from({ length: TILE }, () => 2 + Math.floor(r() * 3));
  const soilPx = grain(P.soil, 0.16, 0.5);
  tile(at(T.topSide), (x, y) => (y < fringe[x] ? (y === fringe[x] - 1 ? shade(P.top, -0.15) : topPx(x, y)) : soilPx()));
  tile(at(T.soil), (x, y) => { const peb = (x * 7 + y * 13) % 29 === 0; return peb ? shade(P.soil, 0.25) : soilPx(); });
  tile(at(T.sand), (x, y) => { const v = r(); const ripple = (y + Math.floor(x / 4)) % 5 === 0; return ripple ? shade(P.sand, -0.08) : v < 0.4 ? shade(P.sand, (r() - 0.5) * 0.14) : P.sand; });
  tile(at(T.clay), (x, y) => { const band = Math.floor(y / 4) % 2; return shade(P.clay, (band ? 0.06 : -0.05) + (r() - 0.5) * 0.08 + (x % 7 === 0 && r() < 0.4 ? -0.15 : 0)); });
  tile(at(T.gravel), () => { const v = r(); return v < 0.3 ? shade(P.gravel, 0.22) : v < 0.6 ? shade(P.gravel, -0.2) : shade(P.gravel, (r() - 0.5) * 0.1); });
  tile(at(T.stone), (x, y) => { const v = r(); const crack = (x + y * 3) % 11 === 0 && r() < 0.6; return crack ? shade(P.stone, -0.3) : v < 0.35 ? shade(P.stone, (r() - 0.5) * 0.26) : P.stone; });
  {
    const seeds = Array.from({ length: 9 }, () => [r() * 16, r() * 16, (r() - 0.5) * 0.25] as const);
    tile(at(T.cobble), (x, y) => {
      let b = 1e9, b2 = 1e9, k = 0;
      seeds.forEach(([sx, sy], i) => { for (const ox of [-16, 0, 16]) for (const oy of [-16, 0, 16]) { const d = (x - sx - ox) ** 2 + (y - sy - oy) ** 2; if (d < b) { b2 = b; b = d; k = i; } else if (d < b2) b2 = d; } });
      return Math.sqrt(b2) - Math.sqrt(b) < 1.1 ? shade(P.cobble, -0.38) : shade(P.cobble, seeds[k][2] + (r() - 0.5) * 0.08);
    });
  }
  // granite: speckled pink-grey grains; obsidian: glassy black with violet glints
  tile(at(T.granite), () => { const v = r(); return v < 0.18 ? shade(P.granite, 0.3) : v < 0.32 ? shade(P.granite, -0.35) : v < 0.4 ? mix(P.granite, "#F0B8A8", 0.4) : shade(P.granite, (r() - 0.5) * 0.1); });
  tile(at(T.obsidian), (x, y) => { const s = (x + y) % 9 === 0 || (x - y + 16) % 13 === 0; return s ? mix(P.obsidian, "#B98AFF", 0.45) : shade(P.obsidian, (r() - 0.5) * 0.15 + (y / 16) * -0.1); });
  const barkCols = Array.from({ length: TILE }, () => (r() - 0.5) * 0.3);
  tile(at(T.bark), (x) => { const v = r(); return x % 4 === 0 && v < 0.7 ? shade(P.bark, -0.28) : shade(P.bark, barkCols[x] + (v - 0.5) * 0.06); });
  tile(at(T.ring), (x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return d > 7 ? shade(P.bark, -0.1) : Math.floor(d) % 3 === 0 ? shade(P.ring, -0.2) : shade(P.ring, (r() - 0.5) * 0.08); });
  tile(at(T.plank), (x, y) => { const row = Math.floor(y / 4), seam = y % 4 === 3, off = (row * 7) % 16; const end = (x + off) % 16 === 0; return seam || end ? shade(P.plank, -0.32) : (x + off) % 16 === 2 && y % 4 === 1 ? shade(P.plank, -0.45) : shade(P.plank, (row % 2 ? 0.05 : -0.04) + (r() - 0.5) * 0.08); });
  const leafPx = (base: string) => () => { const v = r(); return v < 0.18 ? shade(base, -0.35) : v < 0.45 ? shade(base, 0.12) : v < 0.5 ? mix(base, "#fffbe0", 0.3) : base; };
  tile(at(T.leaves), leafPx(P.leaves));
  tile(at(T.leaves2), leafPx(P.leaves2));
  tile(at(T.brick), (x, y) => { const row = Math.floor(y / 4), off = row % 2 ? 4 : 0; return y % 4 === 3 || (x + off) % 8 === 7 ? P.mortar : shade(P.brick, (r() - 0.5) * 0.16 + (row % 2 ? 0.04 : -0.02)); });
  // marble: veined slabs; the top a carved rosette
  tile(at(T.marble), (x, y) => { const vein = Math.abs(Math.sin(x * 0.45 + y * 0.2) * 4 + 8 - y) < 0.6 || Math.abs(x - 3 - y * 0.6) < 0.5; return vein ? shade(P.marble, -0.22) : x === 0 || x === 15 ? shade(P.marble, -0.12) : shade(P.marble, (r() - 0.5) * 0.05 + 0.03); });
  tile(at(T.marbleTop), (x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return x === 0 || y === 0 || x === 15 || y === 15 ? shade(P.marble, -0.18) : d > 5 && d < 6.2 ? shade(P.marble, -0.2) : d < 2 ? shade(P.marble, -0.12) : shade(P.marble, (r() - 0.5) * 0.04); });
  tile(at(T.sandstone), (x, y) => { void x; const band = y % 5 === 4; return band ? shade(P.sandstone, -0.2) : shade(P.sandstone, (y % 5) * 0.02 + (r() - 0.5) * 0.1); });
  tile(at(T.roof), (x, y) => { const row = Math.floor(y / 4), off = row % 2 ? 3 : 0; return y % 4 === 3 ? shade(P.roof, -0.38) : (x + off) % 6 === 0 ? shade(P.roof, -0.22) : shade(P.roof, (3 - (y % 4)) * 0.05 + (r() - 0.5) * 0.05); });
  {
    const glass = night ? "#FFD97A" : P.window;
    tile(at(T.window), (x, y) => { if (x < 2 || x > 13 || y < 2 || y > 13) return shade(P.plank, -0.15); if (x === 7 || x === 8 || y === 7 || y === 8) return shade(P.plank, -0.3); return (x - y === 2 || x - y === 3) && x < 7 && y < 7 ? mix(glass, "#ffffff", 0.6) : shade(glass, (y - 8) * (night ? 0.01 : 0.02)); });
  }
  tile(at(T.metal), (x, y) => { if (x === 0 || y === 0) return shade(P.metal, 0.22); if (x === 15 || y === 15) return shade(P.metal, -0.3); if ((x === 2 || x === 13) && (y === 2 || y === 13)) return shade(P.metal, 0.35); return (x + y) % 9 === 0 ? shade(P.metal, 0.08) : shade(P.metal, (r() - 0.5) * 0.06); });
  // vault steel: dark gold-trimmed plates with heavy rivets and a lock-wheel motif
  tile(at(T.vault), (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return "#C9962A";
    if (x === 1 || y === 1) return "#F5D36A";
    const d = Math.hypot(x - 7.5, y - 7.5);
    if (d > 3.6 && d < 4.6) return (Math.floor(Math.atan2(y - 7.5, x - 7.5) * 2.5) % 2) ? "#8E9AAE" : "#5C6678";
    if ((x === 3 || x === 12) && (y === 3 || y === 12)) return "#F5D36A";
    return shade("#3E4656", (r() - 0.5) * 0.08 - (y / 16) * 0.08);
  });
  tile(at(T.vaultTop), (x, y) => { if (x === 0 || y === 0 || x === 15 || y === 15) return "#C9962A"; return (x + y) % 4 === 0 ? "#4A5466" : shade("#3E4656", (r() - 0.5) * 0.06); });
  // crate: planks with a cross brace
  tile(at(T.crateSide), (x, y) => { if (x < 2 || x > 13 || y < 2 || y > 13) return shade(P.plank, -0.35); if (Math.abs(x - y) < 1.5 || Math.abs(x + y - 15) < 1.5) return shade(P.plank, -0.12); return y % 4 === 1 ? shade(P.plank, -0.2) : shade(P.plank, 0.08 + (r() - 0.5) * 0.08); });
  tile(at(T.crateTop), (x, y) => { if (x < 2 || x > 13 || y < 2 || y > 13) return shade(P.plank, -0.35); return x % 4 === 1 ? shade(P.plank, -0.2) : shade(P.plank, 0.1 + (r() - 0.5) * 0.08); });
  // barrel: staves with iron hoops
  tile(at(T.barrelSide), (x, y) => { if (y === 2 || y === 3 || y === 12 || y === 13) return shade(P.metal, -0.25 + (x % 5 === 0 ? 0.3 : 0)); return x % 4 === 0 ? shade(P.bark, -0.2) : shade(mix(P.bark, P.plank, 0.5), 0.05 - Math.abs(y - 7.5) * 0.015 + (r() - 0.5) * 0.06); });
  tile(at(T.barrelTop), (x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return d > 7 ? shade(P.metal, -0.3) : d > 6 ? shade(P.metal, -0.1) : y % 3 === 0 ? shade(P.plank, -0.2) : shade(P.plank, (r() - 0.5) * 0.06); });
  // clay pot: terracotta with a painted zig-zag band
  tile(at(T.potSide), (x, y) => { if (y < 2) return shade(P.pot, -0.3); if (y >= 6 && y <= 8) return (x + (y === 7 ? 2 : 0)) % 4 < 2 ? "#2A1A14" : mix(P.pot, "#F5E6C8", 0.6); return shade(P.pot, 0.05 - Math.abs(y - 9) * 0.012 + (r() - 0.5) * 0.05); });
  tile(at(T.potTop), (x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return d < 3.5 ? "#1A100C" : d < 5 ? shade(P.pot, -0.25) : shade(P.pot, (r() - 0.5) * 0.05); });
  tile(at(T.hayTop), (x, y) => { void y; const v = r(); return v < 0.25 ? shade(P.hay, -0.2) : v < 0.4 ? shade(P.hay, 0.18) : x % 3 === 0 ? shade(P.hay, -0.08) : P.hay; });
  tile(at(T.haySide), (x, y) => { if (y === 4 || y === 11) return "#8A5A2A"; const v = r(); return v < 0.3 ? shade(P.hay, -0.18) : (x + y) % 5 === 0 ? shade(P.hay, 0.2) : P.hay; });
  tile(at(T.accent), (x, y) => ((x >> 1) + (y >> 1)) % 2 ? shade(P.accent, -0.08 + (r() - 0.5) * 0.06) : shade(P.accent, 0.06));
  tile(at(T.accent2), (x, y) => { void x; return y % 6 < 3 ? P.accent2 : shade(P.accent2, -0.18); });
  tile(at(T.path), (x, y) => { const e = (x % 5 === 0 && y % 2) || (y % 5 === 0 && x % 2); return e ? shade(P.path, -0.2) : shade(P.path, (r() - 0.5) * 0.14); });
  tile(at(T.crystal), (x, y) => { const f = ((x + y) >> 2) % 3; return f === 0 ? mix(P.crystal, "#ffffff", 0.45) : f === 1 ? P.crystal : shade(P.crystal, -0.3); });
  tile(at(T.lamp), (x, y) => { if (x < 2 || x > 13 || y < 1 || y > 14) return "#3A3346"; if (x === 2 || x === 13 || y === 2 || y === 13) return "#6B5E7A"; const d = Math.hypot(x - 7.5, y - 7.5); return d < 3 ? "#FFFDE8" : mix(P.lamp, "#ffffff", 0.3 - d * 0.04); });
  tile(at(T.bedrock), () => shade("#2A2633", (r() - 0.5) * 0.5));
  tile(at(T.ice), (x, y) => { const s = (x + y * 2) % 13; return s === 0 || s === 1 ? "#FFFFFF" : shade(P.ice, (r() - 0.5) * 0.08 + (y / 16) * -0.1); });
  tile(at(T.boomSide), (x, y) => { if (y >= 6 && y <= 9) return (x + y) % 4 < 2 ? "#1d1d24" : "#FFC83D"; if (y === 0 || y === 15 || y === 3 || y === 12) return "#8E1B1B"; return x % 5 === 0 ? "#C22B2B" : (x === 2 ? "#FF7A6A" : "#E23B3B"); });
  tile(at(T.boomTop), (x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return d > 7.2 ? "#8E1B1B" : d > 6 ? "#B92626" : d < 2 ? "#FFC83D" : "#D63030"; });
  // the Grand Diamond Chest: gold frame, a diamond-studded lid, a glowing keyhole
  tile(at(T.grandSide), (x, y) => {
    if (x < 2 || x > 13 || y < 1 || y > 14) return x + y < 8 ? "#FFF1A8" : "#D99A1E";
    if (y === 5 || y === 6) return "#F5C53A";
    if ((x === 4 || x === 11) && (y === 9 || y === 11)) return "#7CF5FF";
    if (x >= 7 && x <= 8 && y >= 8 && y <= 11) return y === 8 ? "#FFFFFF" : "#9FF0FF";
    return shade("#7A2E9E", (r() - 0.5) * 0.08 - (y / 16) * 0.1);
  });
  tile(at(T.grandTop), (x, y) => { if (x < 2 || x > 13 || y < 2 || y > 13) return "#E8AE2E"; const d = Math.abs(x - 7.5) + Math.abs(y - 7.5); return d < 3 ? (d < 1.5 ? "#FFFFFF" : "#7CF5FF") : d < 4 ? "#2E9BFF" : shade("#8E3AB8", (r() - 0.5) * 0.08); });
  // cursed urn: dark clay with a glowing skull rune
  tile(at(T.urnSide), (x, y) => { if (y < 2 || y > 13) return "#2A1A2E"; const rune = (y >= 5 && y <= 10) && ((x === 5 || x === 10) && y < 8 || (y === 9 && x > 5 && x < 10) || (x >= 6 && x <= 9 && y === 6)); return rune ? P.curse : shade("#4A2E52", (r() - 0.5) * 0.1 - Math.abs(y - 8) * 0.01); });
  tile(at(T.urnTop), (x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return d < 3 ? P.curse : d < 5 ? "#2A1A2E" : shade("#4A2E52", (r() - 0.5) * 0.1); });
  tile(at(T.cactusSide), (x, y) => { if (x % 5 === 2) return shade(P.cactus, -0.25); if ((x * 3 + y * 5) % 17 === 0) return "#F5F0D0"; return shade(P.cactus, (r() - 0.5) * 0.1 + (x % 5 === 0 ? 0.1 : 0)); });
  tile(at(T.cactusTop), (x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return d > 7 ? shade(P.cactus, -0.3) : d < 2 ? "#FF6FA8" : shade(P.cactus, (r() - 0.5) * 0.1); });
  // fool's gold: a decoy that glitters like treasure but is just stone
  tile(at(T.gilded), (x, y) => { const v = r(); return v < 0.12 ? "#FFF1A8" : v < 0.35 ? shade("#C9A23A", (r() - 0.5) * 0.2) : (x + y) % 7 === 0 ? "#8A6A1E" : shade(P.stone, (r() - 0.5) * 0.15); });

  // ---- the raid's own blocks
  // a monster nest: knotted dark growth with glowing veins and a slit eye
  tile(at(T.nestSide), (x, y) => {
    const vein = Math.abs(Math.sin(x * 0.7 + y * 0.35) * 3 + 8 - y) < 0.7 || Math.abs(Math.sin(y * 0.6) * 3 + 8 - x) < 0.6;
    if (y >= 6 && y <= 9 && x >= 5 && x <= 10) return (x === 7 || x === 8) ? "#1A0A14" : y === 6 || y === 9 ? shade(P.curse, 0.2) : "#FFE45C";
    return vein ? mix(P.curse, "#ffffff", 0.25) : shade("#3A1E3E", (r() - 0.5) * 0.2 - (y / 16) * 0.1);
  });
  tile(at(T.nestTop), (x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return d < 2.5 ? "#FFE45C" : d < 4 ? P.curse : d < 5 ? "#1A0A14" : shade("#3A1E3E", (r() - 0.5) * 0.2); });
  // the energy gate: a dark frame and bright diagonal force bands
  tile(at(T.gate), (x, y) => { if (x === 0 || x === 15) return "#1E2A44"; const band = (x + y) % 6; return band < 2 ? "#E8FFFF" : band < 4 ? "#3DF5FF" : "#1C6A9A"; });
  // the beacon core: a framed power cell with a glowing glyph
  tile(at(T.coreSide), (x, y) => { if (x < 2 || x > 13) return shade(P.metal, x === 0 || x === 15 ? -0.3 : 0.1); if (y < 2 || y > 13) return shade(P.metal, -0.15); const d = Math.abs(x - 7.5) + Math.abs(y - 7.5); return d < 2.5 ? "#FFFFFF" : d < 5 ? "#7CF5FF" : (x + y) % 3 === 0 ? "#2E9BFF" : "#1A3A6A"; });
  tile(at(T.coreTop), (x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return d < 3 ? "#FFFFFF" : d < 5 ? "#7CF5FF" : x === 0 || y === 0 || x === 15 || y === 15 ? shade(P.metal, -0.3) : shade(P.metal, (r() - 0.5) * 0.08); });
  // an iron cage: bars with dark gaps, rivets at the joins
  tile(at(T.cage), (x, y) => { const bar = x % 4 === 1 || y === 0 || y === 15; if (!bar) return "#14141C"; return (x % 4 === 1 && (y === 0 || y === 15)) ? shade(P.metal, 0.3) : shade(P.metal, -0.1 + (x % 4 === 1 ? 0.08 : 0) + (r() - 0.5) * 0.06); });
  // a rampart: heavy fortified blocks bound with iron bands
  tile(at(T.rampart), (x, y) => {
    if (y === 3 || y === 12) return shade(P.metal, -0.2 + (x % 5 === 0 ? 0.35 : 0));
    const row = y < 3 ? 0 : y < 12 ? 1 : 2, off = row === 1 ? 4 : 0;
    if ((x + off) % 8 === 7) return shade(P.stone, -0.45);
    return shade(P.stone, -0.12 + (r() - 0.5) * 0.14 + (row === 1 ? 0.05 : -0.05));
  });
  // the rift: a swirl of violet and magenta light
  tile(at(T.rift), (x, y) => { const a = Math.atan2(y - 7.5, x - 7.5), d = Math.hypot(x - 7.5, y - 7.5); const s2 = Math.sin(a * 3 + d * 0.9); return d < 2 ? "#FFFFFF" : s2 > 0.55 ? "#FF7AF0" : s2 > -0.2 ? "#B05CFF" : "#3A1466"; });

  // each block's average side colour, for debris
  const data = ctx.getImageData(0, 0, cv.width, cv.height).data;
  const avg = new Float32Array(B.COUNT * 3);
  for (let id = 1; id < B.COUNT; id++) {
    const t = BLOCKS[id].tiles[1];
    const ox = (t % ATLAS_COLS) * TILE, oy = Math.floor(t / ATLAS_COLS) * TILE;
    let R = 0, G = 0, Bl = 0;
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) { const i = ((oy + y) * cv.width + ox + x) * 4; R += data[i]; G += data[i + 1]; Bl += data[i + 2]; }
    const n = TILE * TILE * 255;
    avg[id * 3] = R / n; avg[id * 3 + 1] = G / n; avg[id * 3 + 2] = Bl / n;
  }
  return { canvas: cv, avg };
}

/** a colour for UI swatches */
export const swatch = (hex: string) => { const [r, g, b] = rgb(hex); return `rgb(${r},${g},${b})`; };
