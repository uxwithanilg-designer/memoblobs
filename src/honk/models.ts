// Honk Out — every model, built from cubes in code. Vehicles are cute characters: googly eyes on the hood looking where
// they drive, a smiling grille, headlights and tail lights, and their own kit (a taxi sign, a police light bar, bus
// windows, an ice-cream cone, a fire ladder…); their paint is the colour of the passengers they carry. Passengers are
// little people in their colour's shirt with all sorts of hair and hats. Buildings, trees and street things dress
// the twenty districts. Vehicles face +x; people face +z; everything stands on y = 0.
import { Rng, h3, mix, shade } from "./core";
import { Grid } from "./voxel";

export type VType = "mini" | "tuktuk" | "sedan" | "taxi" | "police" | "sport" | "jeep" | "hatch" | "pickup" | "van" | "ambulance" | "icecream" | "tractor" | "limo" | "bus" | "school" | "truck" | "fire" | "garbage" | "camper";
export const VSPEC: Record<VType, { len: 1 | 2 | 3; seats: number; name: string }> = {
  mini: { len: 1, seats: 2, name: "Mini" }, tuktuk: { len: 1, seats: 2, name: "Tuk-tuk" },
  sedan: { len: 2, seats: 4, name: "Sedan" }, taxi: { len: 2, seats: 4, name: "Taxi" }, police: { len: 2, seats: 4, name: "Police car" }, sport: { len: 2, seats: 3, name: "Sports car" },
  jeep: { len: 2, seats: 4, name: "Jeep" }, hatch: { len: 2, seats: 4, name: "Hatchback" }, pickup: { len: 2, seats: 3, name: "Pickup" }, van: { len: 2, seats: 6, name: "Van" },
  ambulance: { len: 2, seats: 4, name: "Ambulance" }, icecream: { len: 2, seats: 4, name: "Ice-cream van" }, tractor: { len: 2, seats: 2, name: "Tractor" },
  limo: { len: 3, seats: 6, name: "Limo" }, bus: { len: 3, seats: 8, name: "Bus" }, school: { len: 3, seats: 8, name: "School bus" }, truck: { len: 3, seats: 6, name: "Truck" },
  fire: { len: 3, seats: 6, name: "Fire truck" }, garbage: { len: 3, seats: 6, name: "Garbage truck" }, camper: { len: 3, seats: 6, name: "Camper" },
};
/** cubes per grid cell (vehicles and the lot) */
export const VOX = 10;

const DARK = "#1e1e2a", GLASS = "#9ad8ff", TYRE = "#26262e", HUB = "#b4bcc8";

/** a vehicle in its paint colour */
export function vehicleGrid(type: VType, paint: string, seed = 1): Grid {
  const spec = VSPEC[type];
  const L = spec.len * VOX - 2, W = 8;
  const tall = type === "van" || type === "ambulance" || type === "icecream" || type === "bus" || type === "school" || type === "truck" || type === "fire" || type === "garbage" || type === "camper";
  const g = new Grid(L, 16, W);
  const body = paint, dark = shade(paint, -0.28), light = shade(paint, 0.3);
  const top = tall ? 9 : 5;
  // wheels
  const wheel = (x: number) => { for (const z of [0, W - 1]) { g.box(x - 1, 0, z, x + 1, 2, z, TYRE); g.set(x, 1, z, HUB); } };
  // the body
  g.box(0, 2, 1, L - 1, 4, W - 2, body);
  g.box(0, 2, 1, L - 1, 2, W - 2, dark);
  if (tall) {
    g.box(1, 5, 1, L - 1, top, W - 2, body);
    g.box(1, top, 1, L - 1, top, W - 2, light);
    // windows along the side and the windscreen at the front
    for (let x = 3; x < L - 4; x += 3) { g.box(x, 6, 1, x + 1, 7, 1, GLASS); g.box(x, 6, W - 2, x + 1, 7, W - 2, GLASS); }
    g.box(L - 1, 6, 2, L - 1, 8, W - 3, GLASS);
  } else {
    // a cabin set back from the nose, glass all round
    const c0 = Math.max(1, Math.round(L * 0.25)), c1 = Math.round(L * 0.68);
    g.box(c0, 5, 1, c1, 6, W - 2, GLASS);
    g.box(c0 + 1, 7, 2, c1 - 1, 7, W - 3, light);
    g.box(c0, 5, 1, c0, 6, W - 2, body); g.box(c1, 5, 2, c1, 6, W - 3, body);
  }
  // headlights, the grille's smile, tail lights
  g.set(L - 1, 3, 1, "#fff4b0"); g.set(L - 1, 3, W - 2, "#fff4b0");
  for (let z = 2; z < W - 2; z++) g.set(L - 1, z === 2 || z === W - 3 ? 3 : 2, z, DARK);
  g.set(0, 3, 1, "#ff3a3a"); g.set(0, 3, W - 2, "#ff3a3a");
  // googly eyes on the hood (seen from above), looking forward
  const ex = tall ? L - 2 : Math.min(L - 2, Math.round(L * 0.8)), ey = tall ? top + 1 : 5;
  for (const z of [2, W - 3]) { g.box(ex - 1, ey, z - 1 + (z > 3 ? 0 : 0), ex, ey, z, "#ffffff"); g.set(ex, ey, z, DARK); }
  if (!tall) { g.box(ex - 1, 4, 1, ex, 4, W - 2, body); }
  // each type's own kit
  const r = new Rng(seed);
  switch (type) {
    case "taxi": g.box(Math.round(L * 0.45), 8, 3, Math.round(L * 0.45) + 1, 8, W - 4, "#ffd23f"); g.set(Math.round(L * 0.45), 8, 4, DARK); for (let x = 1; x < L - 1; x += 2) g.set(x, 4, 0 + 1, x % 4 === 1 ? DARK : "#ffffff"); break;
    case "police": g.box(Math.round(L * 0.42), 8, 2, Math.round(L * 0.42) + 1, 8, 3, "#ff3a3a"); g.box(Math.round(L * 0.42), 8, W - 4, Math.round(L * 0.42) + 1, 8, W - 3, "#3a7aff"); g.box(2, 3, 1, L - 3, 3, 1, "#ffffff"); g.box(2, 3, W - 2, L - 3, 3, W - 2, "#ffffff"); break;
    case "sport": g.box(0, 5, 2, 1, 5, W - 3, dark); g.box(0, 6, 1, 0, 6, W - 2, dark); for (let x = 2; x < L - 1; x++) g.set(x, 4, Math.floor(W / 2), "#ffffff"); break;
    case "jeep": g.box(0, 3, 3, 0, 5, 4, TYRE); g.box(Math.round(L * 0.25), 8, 1, Math.round(L * 0.68), 8, W - 2, dark); break;
    case "pickup": for (let x = 1; x < Math.round(L * 0.25); x++) for (let z = 2; z < W - 2; z++) g.set(x, 4, z, DARK); g.box(1, 5, 1, Math.round(L * 0.25) - 1, 5, 1, body); g.box(1, 5, W - 2, Math.round(L * 0.25) - 1, 5, W - 2, body); break;
    case "ambulance": g.box(Math.round(L * 0.4), top - 1, 1, Math.round(L * 0.4) + 2, top - 1, 1, "#ff3a3a"); g.set(Math.round(L * 0.4) + 1, top - 2, 1, "#ff3a3a"); g.set(Math.round(L * 0.4) + 1, top, 1, "#ff3a3a"); g.box(L - 3, top + 1, 3, L - 2, top + 1, 4, "#3a7aff"); break;
    case "icecream": { const cx = Math.round(L * 0.45); g.box(cx, top + 1, 3, cx + 1, top + 3, 4, "#e0a050"); g.blob(cx + 0.5, top + 5, 3.5, 1.8, 1.6, 1.8, "#ff9ad8"); g.set(cx + 1, top + 7, 3, "#ff3a5a"); for (let x = 2; x < L - 2; x += 2) g.set(x, 4, 1, x % 4 ? "#ffffff" : "#ff9ad8"); break; }
    case "tractor": g.box(1, 0, 0, 4, 5, 1, TYRE); g.box(1, 0, W - 2, 4, 5, W - 1, TYRE); g.set(2, 3, 0, HUB); g.set(2, 3, W - 1, HUB); g.box(L - 4, 5, 3, L - 4, 9, 3, DARK); break;
    case "limo": for (let x = 3; x < L - 3; x += 3) { g.set(x, 5, 1, "#ffffff"); g.set(x, 5, W - 2, "#ffffff"); } g.box(1, 3, 0 + 1, L - 2, 3, 1, light); g.box(Math.round(L * 0.5), 8, 3, Math.round(L * 0.5), 8, 4, "#ffffff"); break;
    case "bus": g.box(1, 3, 1, L - 1, 3, 1, "#ffffff"); g.box(1, 3, W - 2, L - 1, 3, W - 2, "#ffffff"); g.box(2, top + 1, 2, L - 3, top + 1, W - 3, shade(body, 0.15)); break;
    case "school": g.box(1, 4, 1, L - 1, 4, 1, DARK); g.box(1, 4, W - 2, L - 1, 4, W - 2, DARK); g.box(L - 1, 9, 2, L - 1, 9, W - 3, "#ff3a3a"); g.set(L - 3, top + 1, 2, "#ff3a3a"); g.set(L - 3, top + 1, W - 3, "#ff3a3a"); break;
    case "truck": g.box(1, 5, 1, Math.round(L * 0.65), top + 1, W - 2, shade(body, 0.12)); g.box(1, top + 1, 1, Math.round(L * 0.65), top + 1, W - 2, "#ffffff"); break;
    case "fire": for (let x = 2; x < L - 4; x++) { g.set(x, top + 1, 2, "#c8ccd8"); g.set(x, top + 1, W - 3, "#c8ccd8"); if (x % 2 === 0) for (let z = 3; z < W - 3; z++) g.set(x, top + 1, z, "#c8ccd8"); } g.box(L - 3, top + 1, 3, L - 2, top + 1, 4, "#ff3a3a"); break;
    case "garbage": g.box(1, 5, 1, Math.round(L * 0.6), top + 1, W - 2, shade(body, -0.12)); for (let x = 2; x < Math.round(L * 0.6); x += 2) g.box(x, 6, 1, x, top, 1, shade(body, -0.3)); break;
    case "camper": g.box(Math.round(L * 0.6), top + 1, 1, L - 2, top + 2, W - 2, "#ffffff"); g.box(2, 4, 1, L - 2, 4, 1, "#ffffff"); g.box(3, 6, 0, 5, 7, 0, "#ffd23f"); break;
    case "tuktuk": g.box(0, 5, 1, L - 3, 5, W - 2, body); for (const z of [1, W - 2]) g.box(1, 5, z, 1, 8, z, DARK); g.box(0, 9, 1, L - 3, 9, W - 2, shade(body, 0.25)); break;
    case "mini": g.box(2, 7, 2, L - 3, 7, W - 3, "#ffffff"); break;
    case "hatch": g.box(1, 5, 1, 1, 6, W - 2, GLASS); break;
    default: break;
  }
  void r;
  wheel(2); wheel(L - 3);
  if (spec.len === 3) wheel(Math.round(L / 2));
  return g;
}

export type PStyle = "kid" | "adult" | "granny" | "worker" | "tourist" | "robot" | "elf" | "witch" | "astro" | "chef" | "cowboy" | "beanie" | "cap" | "bun" | "punk" | "king";
const SKIN = ["#ffd8b8", "#f0c090", "#c88a5a", "#8a5a3a", "#5a3a2a"];
const HAIR = ["#2a1a10", "#5a3a1a", "#e0b04a", "#c04a1a", "#1a1a1a", "#8a5a3a"];
/** a passenger in a shirt of its colour (facing +z) */
export function personGrid(style: PStyle, shirt: string, seed = 1): Grid {
  const r = new Rng(seed);
  const g = new Grid(7, 15, 5);
  const skin = style === "robot" ? "#b4bcc8" : SKIN[r.int(0, SKIN.length - 1)];
  const hair = style === "granny" ? "#e8e8f0" : HAIR[r.int(0, HAIR.length - 1)];
  const pants = r.pick(["#2a3a6a", "#3a3a4a", "#5a4a3a", "#1a2a3a", "#4a2a4a"]);
  const kid = style === "kid";
  const leg = kid ? 2 : 4;
  // legs, body, arms, head
  g.box(2, 0, 1, 2, leg - 1, 2, pants); g.box(4, 0, 1, 4, leg - 1, 2, pants);
  g.set(2, 0, 3, DARK); g.set(4, 0, 3, DARK);
  g.box(1, leg, 1, 5, leg + 3, 3, shirt);
  g.box(0, leg + 1, 1, 0, leg + 3, 2, shirt); g.box(6, leg + 1, 1, 6, leg + 3, 2, shirt);
  g.set(0, leg, 2, skin); g.set(6, leg, 2, skin);
  const hy = leg + 4;
  g.box(2, hy, 1, 4, hy + 2, 3, skin);
  g.set(2, hy + 1, 3, DARK); g.set(4, hy + 1, 3, DARK);
  if (style !== "robot") g.set(3, hy, 3, shade(skin, -0.25));
  // hair and hats
  const top = hy + 3;
  switch (style) {
    case "robot": g.box(2, hy, 1, 4, hy + 2, 3, "#b4bcc8"); g.set(2, hy + 1, 3, "#3af0ff"); g.set(4, hy + 1, 3, "#3af0ff"); g.set(3, top, 2, DARK); g.set(3, top + 1, 2, "#ff3a3a"); break;
    case "granny": g.box(2, top - 1, 0, 4, top - 1, 1, hair); g.box(2, top, 1, 4, top, 2, hair); g.set(3, top + 1, 1, hair); break;
    case "worker": g.box(1, top, 1, 5, top, 3, "#ffd23f"); g.box(2, top + 1, 1, 4, top + 1, 3, "#ffd23f"); break;
    case "tourist": g.box(0, top, 0, 6, top, 4, "#f0e0a0"); g.box(2, top + 1, 1, 4, top + 1, 3, "#f0e0a0"); g.set(3, leg + 2, 4, DARK); break;
    case "elf": g.box(2, top, 1, 4, top, 3, "#3ab04a"); g.box(3, top + 1, 2, 3, top + 2, 2, "#3ab04a"); g.set(3, top + 3, 2, "#ffffff"); break;
    case "witch": g.box(1, top, 0, 5, top, 4, "#5a2a8a"); g.box(2, top + 1, 1, 4, top + 1, 3, "#5a2a8a"); g.set(3, top + 2, 2, "#5a2a8a"); g.set(3, top + 3, 1, "#5a2a8a"); break;
    case "astro": g.box(1, hy - 1, 0, 5, top, 4, "#e8f0ff"); g.box(2, hy, 4, 4, hy + 2, 4, "#5ab4ff"); break;
    case "chef": g.box(2, top, 1, 4, top + 2, 3, "#ffffff"); g.box(1, top + 2, 1, 5, top + 3, 3, "#ffffff"); break;
    case "cowboy": g.box(0, top, 0, 6, top, 4, "#8a5a2a"); g.box(2, top + 1, 1, 4, top + 2, 3, "#8a5a2a"); break;
    case "beanie": g.box(2, top, 1, 4, top + 1, 3, r.pick(["#ff5a5a", "#5a8aff", "#3ad07a"])); g.set(3, top + 2, 2, "#ffffff"); break;
    case "cap": g.box(2, top, 1, 4, top, 3, r.pick(["#ff5a5a", "#3a3a8a", "#ffd23f"])); g.box(2, top, 4, 4, top, 4, DARK); break;
    case "bun": g.box(2, top, 1, 4, top, 3, hair); g.set(3, top + 1, 1, hair); g.box(2, hy + 1, 0, 4, hy + 2, 0, hair); break;
    case "punk": for (let y = 0; y < 3; y++) g.set(3, top + y, 2, r.pick(["#ff3af0", "#3af0ff", "#7aff3a"])); break;
    case "king": g.box(2, top, 1, 4, top, 3, "#ffd23f"); g.set(2, top + 1, 1, "#ffd23f"); g.set(4, top + 1, 1, "#ffd23f"); g.set(3, top + 1, 3, "#ff3a5a"); break;
    default: g.box(2, top, 1, 4, top, 3, hair); g.box(2, hy + 1, 0, 4, hy + 2, 0, hair); break;
  }
  if (kid) g.box(1, leg, 1, 5, leg, 3, shade(shirt, -0.2));
  return g;
}

export type BStyle = "house" | "shop" | "tower" | "apartment" | "cabin" | "adobe" | "pagoda" | "castle" | "barn" | "lighthouse" | "neon" | "dome" | "hut" | "spooky" | "ginger";
/** a building; cols = wall, roof, accent */
export function buildingGrid(style: BStyle, cols: string[], seed: number): Grid {
  const r = new Rng(seed);
  const [wall, roof, acc] = [cols[0], cols[1] ?? shade(cols[0], -0.3), cols[2] ?? "#ffd23f"];
  const win = (lit: boolean) => (lit ? "#ffe8a0" : "#7ab0d8");
  const W = r.int(12, 18), D = r.int(10, 14);
  switch (style) {
    case "house": case "spooky": case "ginger": case "cabin": case "barn": {
      const H = r.int(9, 13), g = new Grid(W, H + Math.ceil(D / 2) + 4, D);
      const wc = style === "spooky" ? "#4a3a5a" : style === "ginger" ? "#c07a3a" : wall;
      g.box(0, 0, 0, W - 1, H, D - 1, wc);
      if (style === "cabin") for (let y = 0; y <= H; y += 2) g.box(0, y, 0, W - 1, y, D - 1, shade(wc, -0.18));
      if (style === "barn") { g.box(Math.round(W / 2) - 2, 0, D - 1, Math.round(W / 2) + 1, 6, D - 1, "#ffffff"); g.line(Math.round(W / 2) - 2, 0, D - 1, Math.round(W / 2) + 1, 6, D - 1, "#ffffff"); }
      if (style === "ginger") for (let x = 0; x < W; x += 2) g.set(x, H, D - 1, "#ffffff");
      // a roof that steps up to a ridge
      for (let k = 0; k <= Math.ceil(D / 2); k++) { const rc = style === "spooky" ? "#2a1a3a" : style === "ginger" ? (k % 2 ? "#ffffff" : "#ff7ab0") : style === "cabin" ? "#ffffff" : k % 2 ? shade(roof, -0.15) : roof; g.box(-1 + 1, H + 1 + k, k, W - 1, H + 1 + k, D - 1 - k, rc); }
      // door and windows
      g.box(Math.round(W / 2) - 1, 0, D - 1, Math.round(W / 2), 3, D - 1, "#5a3a1a");
      for (const x of [2, W - 4]) g.box(x, 5, D - 1, x + 1, 7, D - 1, win(style === "spooky" || r.chance(0.3)));
      g.box(W - 4, H + 1, Math.round(D / 2), W - 3, H + 5, Math.round(D / 2) + 1, shade(wall, -0.3));
      return g;
    }
    case "shop": {
      const H = r.int(10, 14), g = new Grid(W, H + 3, D + 3);
      g.box(0, 0, 0, W - 1, H, D - 1, wall);
      g.box(1, 1, D - 1, W - 2, 5, D - 1, win(true));
      for (let x = 0; x < W; x++) g.box(x, 6, D, x, 6, D + 2, x % 2 ? "#ffffff" : acc);
      g.box(2, H - 3, D - 1, W - 3, H - 1, D - 1, acc); g.box(3, H - 2, D - 1, W - 4, H - 2, D - 1, "#ffffff");
      g.box(0, H + 1, 0, W - 1, H + 1, D - 1, roof);
      return g;
    }
    case "tower": case "apartment": case "neon": {
      const H = style === "tower" ? r.int(30, 56) : style === "neon" ? r.int(28, 50) : r.int(18, 28), g = new Grid(W, H + 4, D);
      g.box(0, 0, 0, W - 1, H, D - 1, style === "neon" ? "#2a2a3a" : wall);
      for (let y = 3; y < H - 1; y += 3) for (let x = 1; x < W - 1; x += 3) {
        const lit = style === "neon" ? r.chance(0.5) : r.chance(0.25);
        g.box(x, y, D - 1, x + 1, y + 1, D - 1, style === "neon" ? (lit ? r.pick(["#ff4ad8", "#4af0ff", "#ffe04a"]) : "#14141e") : win(lit));
        g.box(W - 1, y, Math.min(D - 2, x), W - 1, y + 1, Math.min(D - 2, x + 1), style === "neon" ? (lit ? "#4af0ff" : "#14141e") : win(lit));
        if (style === "apartment" && y % 6 === 0) g.box(x, y - 1, D, x + 1, y - 1, D, shade(wall, -0.3));
      }
      g.box(0, 0, D - 1, Math.round(W / 2), 2, D - 1, style === "neon" ? "#ff4ad8" : roof);
      g.box(0, H + 1, 0, W - 1, H + 1, D - 1, roof);
      if (style !== "apartment") g.box(Math.round(W / 2), H + 2, Math.round(D / 2), Math.round(W / 2), H + 3, Math.round(D / 2), "#ff3a3a");
      if (style === "neon") for (let y = 6; y < H - 4; y++) g.set(W - 1, y, 0, y % 4 < 2 ? "#ff4ad8" : "#4af0ff");
      return g;
    }
    case "adobe": { const H = r.int(8, 12), g = new Grid(W, H + 3, D); g.box(0, 0, 0, W - 1, H, D - 1, wall); for (let x = 1; x < W; x += 3) g.set(x, H - 1, D, "#6a4a2a"); g.box(Math.round(W / 2) - 1, 0, D - 1, Math.round(W / 2), 4, D - 1, "#6a4a2a"); g.box(2, 5, D - 1, 3, 6, D - 1, "#3a2a1a"); g.box(1, H + 1, 1, W - 2, H + 1, D - 2, shade(wall, 0.15)); return g; }
    case "pagoda": { const g = new Grid(W + 4, 34, D + 4); let y = 0; for (let k = 0; k < 3; k++) { const s = k * 2; g.box(2 + s, y, 2 + s, W + 1 - s, y + 6, D + 1 - s, wall); g.box(s, y + 7, s, W + 3 - s, y + 7, D + 3 - s, roof); g.set(s, y + 8, s, roof); g.set(W + 3 - s, y + 8, D + 3 - s, roof); y += 9; } g.box(Math.round(W / 2) + 1, y, Math.round(D / 2) + 1, Math.round(W / 2) + 2, y + 4, Math.round(D / 2) + 2, acc); return g; }
    case "castle": { const H = r.int(18, 26), g = new Grid(W, H + 4, D); g.box(0, 0, 0, W - 1, H, D - 1, wall); for (let x = 0; x < W; x += 2) { g.set(x, H + 1, 0, wall); g.set(x, H + 1, D - 1, wall); } for (let z = 0; z < D; z += 2) { g.set(0, H + 1, z, wall); g.set(W - 1, H + 1, z, wall); } for (let y = 4; y < H; y += 5) g.box(Math.round(W / 2), y, D - 1, Math.round(W / 2), y + 2, D - 1, "#1a1a2a"); g.box(Math.round(W / 2) - 2, 0, D - 1, Math.round(W / 2) + 1, 5, D - 1, "#5a3a1a"); g.box(Math.round(W / 2), H + 1, Math.round(D / 2), Math.round(W / 2), H + 3, Math.round(D / 2), "#5a3a1a"); g.set(Math.round(W / 2) + 1, H + 3, Math.round(D / 2), acc); return g; }
    case "lighthouse": { const g = new Grid(10, 42, 10); for (let y = 0; y < 34; y++) g.blob(5, y, 5, 4 - y * 0.05, 0.6, 4 - y * 0.05, Math.floor(y / 5) % 2 ? "#ffffff" : "#ff3a3a"); g.box(2, 34, 2, 7, 37, 7, "#ffe8a0"); g.box(1, 38, 1, 8, 38, 8, "#2a2a3a"); g.set(5, 39, 5, "#ff3a3a"); return g; }
    case "dome": { const g = new Grid(W + 2, 14, W + 2); g.blob(W / 2 + 1, 0, W / 2 + 1, W / 2, 12, W / 2, (x, y, z) => (y > 3 && (x + y + z) % 5 === 0 ? "#5ab4ff" : wall)); g.box(Math.round(W / 2) - 1, 0, W, Math.round(W / 2) + 1, 3, W + 1, acc); return g; }
    case "hut": { const g = new Grid(W, 16, D); g.box(1, 0, 1, W - 2, 6, D - 2, wall); for (let k = 0; k < 7; k++) g.box(-1 + k, 7 + k, -1 + k + 1, W - k, 7 + k, D - k - 1, k % 2 ? "#e0c070" : "#c8a050"); g.box(Math.round(W / 2) - 1, 0, D - 2, Math.round(W / 2), 4, D - 2, "#5a3a1a"); return g; }
  }
}

export type TreeKind = "round" | "pine" | "palm" | "blossom" | "autumn" | "snow" | "cactus" | "dead" | "candy" | "crystal";
export function treeGrid(kind: TreeKind, seed: number): Grid {
  const r = new Rng(seed);
  const g = new Grid(14, 24, 14);
  const trunk = kind === "dead" ? "#4a3a4a" : "#6a4a2a";
  const h = r.int(7, 10);
  if (kind === "cactus") { g.box(6, 0, 6, 7, 13, 7, "#4ab04a"); g.box(3, 5, 6, 5, 6, 7, "#4ab04a"); g.box(3, 6, 6, 4, 10, 7, "#4ab04a"); g.box(8, 7, 6, 10, 8, 7, "#4ab04a"); g.box(9, 8, 6, 10, 11, 7, "#4ab04a"); g.set(6, 14, 6, "#ff6a8a"); return g; }
  if (kind === "crystal") { for (let i = 0; i < 4; i++) { const a = i * 1.6, hh = r.int(8, 16); for (let y = 0; y < hh; y++) g.blob(7 + Math.cos(a) * 2 * (y / hh), y, 7 + Math.sin(a) * 2 * (y / hh), 1.2, 0.6, 1.2, y > hh - 3 ? "#ffffff" : "#7af0ff"); } return g; }
  g.box(6, 0, 6, 7, h, 7, trunk);
  switch (kind) {
    case "round": case "autumn": case "blossom": case "candy": { const cols = kind === "autumn" ? ["#ff8a2a", "#e05a1a", "#ffc43a"] : kind === "blossom" ? ["#ffb4d8", "#ff8ac0", "#ffffff"] : kind === "candy" ? ["#ff7ab0", "#7af0ff", "#ffe04a"] : ["#4ab04a", "#3a9a3a", "#7ad05a"]; g.blob(6.5, h + 4, 6.5, 5.5, 4.5, 5.5, (x, y, z) => (h3(x, y, z) > 0.75 ? cols[2] : y > h + 5 ? cols[0] : cols[1])); break; }
    case "pine": case "snow": for (let k = 0; k < 4; k++) { const rr = 5 - k * 1.1, y = h - 2 + k * 3; g.blob(6.5, y, 6.5, rr, 1.4, rr, (x, yy) => (kind === "snow" && yy >= y + 1 ? "#ffffff" : "#2a7a4a")); } g.set(6, h + 10, 6, kind === "snow" ? "#ffffff" : "#2a7a4a"); break;
    case "palm": for (let i = 0; i < 6; i++) { const a = i * 1.05; g.line(6.5, h + 1, 6.5, 6.5 + Math.cos(a) * 6, h - 1, 6.5 + Math.sin(a) * 6, "#3ab04a", 0.7); } g.blob(6.5, h, 6.5, 1.2, 1.2, 1.2, "#6a4a1a"); break;
    case "dead": for (let i = 0; i < 4; i++) { const a = i * 1.6; g.line(6.5, h - 2, 6.5, 6.5 + Math.cos(a) * 4, h + 3, 6.5 + Math.sin(a) * 4, trunk); } break;
  }
  return g;
}

export type PropKind = "lamp" | "bench" | "hydrant" | "cone" | "barrier" | "bush" | "flowers" | "trash" | "mailbox" | "fountain" | "pumpkin" | "snowman" | "umbrella" | "crate" | "planter" | "sign";
export function propGrid(kind: PropKind, accent = "#ff5a5a", seed = 1): Grid {
  const r = new Rng(seed);
  switch (kind) {
    case "lamp": { const g = new Grid(5, 22, 5); g.box(2, 0, 2, 2, 19, 2, "#3a3a4a"); g.box(1, 19, 1, 3, 20, 3, "#3a3a4a"); g.box(1, 18, 1, 3, 18, 3, "#fff4b0"); return g; }
    case "bench": { const g = new Grid(10, 6, 4); g.box(0, 2, 0, 9, 2, 2, "#a8642a"); g.box(0, 3, 0, 9, 5, 0, "#a8642a"); for (const x of [1, 8]) g.box(x, 0, 0, x, 1, 2, "#3a3a4a"); return g; }
    case "hydrant": { const g = new Grid(4, 6, 4); g.box(1, 0, 1, 2, 4, 2, "#ff3a3a"); g.box(0, 2, 1, 3, 2, 2, "#ff3a3a"); g.box(1, 5, 1, 2, 5, 2, "#c02a2a"); return g; }
    case "cone": { const g = new Grid(7, 9, 7); for (let y = 0; y < 8; y++) { const rr = 3 - y * 0.35; g.blob(3, y, 3, rr, 0.5, rr, y === 3 || y === 4 ? "#ffffff" : "#ff7a1a"); } g.box(0, 0, 0, 6, 0, 6, "#ff7a1a"); return g; }
    case "barrier": { const g = new Grid(10, 6, 2); for (let x = 0; x < 10; x++) g.box(x, 3, 0, x, 4, 1, Math.floor(x / 2) % 2 ? "#ffffff" : "#ff3a3a"); g.box(1, 0, 0, 1, 2, 1, "#3a3a4a"); g.box(8, 0, 0, 8, 2, 1, "#3a3a4a"); return g; }
    case "bush": { const g = new Grid(9, 6, 9); g.blob(4, 2, 4, 4, 3.5, 4, (x, y, z) => (h3(x, y, z) > 0.8 ? accent : "#3ab04a")); return g; }
    case "flowers": { const g = new Grid(8, 3, 8); g.box(0, 0, 0, 7, 0, 7, "#5a3a2a"); for (let i = 0; i < 12; i++) { const x = r.int(0, 7), z = r.int(0, 7); g.set(x, 1, z, "#3ab04a"); g.set(x, 2, z, r.pick(["#ff5a8a", "#ffd23f", "#ffffff", "#b45aff"])); } return g; }
    case "trash": { const g = new Grid(4, 6, 4); g.box(0, 0, 0, 3, 4, 3, "#4a7a4a"); g.box(0, 5, 0, 3, 5, 3, "#3a5a3a"); return g; }
    case "mailbox": { const g = new Grid(4, 8, 4); g.box(1, 0, 1, 2, 4, 2, "#3a3a4a"); g.box(0, 5, 0, 3, 7, 3, "#3a5aff"); return g; }
    case "fountain": { const g = new Grid(16, 9, 16); g.blob(8, 0, 8, 7.5, 2.5, 7.5, "#c8c8d8"); g.blob(8, 1, 8, 6, 1.2, 6, "#5ac0ff"); g.box(7, 0, 7, 8, 6, 8, "#c8c8d8"); g.blob(7.5, 7, 7.5, 2, 1.2, 2, "#9ae0ff"); return g; }
    case "pumpkin": { const g = new Grid(7, 6, 7); g.blob(3, 2, 3, 3, 2.5, 3, (x) => (x % 2 ? "#ff8a1a" : "#e06a0a")); g.set(3, 5, 3, "#3a8a3a"); g.set(2, 3, 6, "#ffe04a"); g.set(4, 3, 6, "#ffe04a"); return g; }
    case "snowman": { const g = new Grid(8, 14, 8); g.blob(4, 3, 4, 3.5, 3.5, 3.5, "#ffffff"); g.blob(4, 8, 4, 2.5, 2.5, 2.5, "#ffffff"); g.blob(4, 11.5, 4, 1.8, 1.8, 1.8, "#ffffff"); g.set(4, 11, 6, "#ff8a1a"); g.box(2, 13, 2, 5, 13, 5, DARK); return g; }
    case "umbrella": { const g = new Grid(12, 12, 12); g.box(6, 0, 6, 6, 9, 6, "#e8e8f0"); g.blob(6, 10, 6, 5.5, 1.5, 5.5, (x, y, z) => (Math.floor(Math.atan2(z - 6, x - 6) * 2) % 2 ? accent : "#ffffff")); return g; }
    case "crate": { const g = new Grid(9, 9, 9); g.box(0, 0, 0, 8, 8, 8, "#c08a4a"); for (let i = 0; i < 9; i++) { g.set(i, i, 8, "#8a5a2a"); g.set(i, 8 - i, 8, "#8a5a2a"); } return g; }
    case "planter": { const g = new Grid(9, 14, 9); g.box(1, 0, 1, 7, 3, 7, "#a8a8b8"); g.blob(4, 7, 4, 3.5, 4, 3.5, "#3ab04a"); g.set(4, 11, 4, accent); return g; }
    case "sign": { const g = new Grid(7, 14, 2); g.box(3, 0, 0, 3, 9, 0, "#8a8a9a"); g.box(0, 9, 0, 6, 13, 1, accent); g.box(1, 10, 1, 5, 12, 1, "#ffffff"); return g; }
  }
}

/** small pickups and markers */
export function itemGrid(kind: "coin" | "key" | "lock" | "chain" | "pin", col = "#ffd23f"): Grid {
  switch (kind) {
    case "coin": { const g = new Grid(7, 7, 3); g.blob(3, 3, 1, 3, 3, 1, (x, y) => (Math.abs(x - 3) + Math.abs(y - 3) < 2 ? shade(col, 0.4) : col)); return g; }
    case "key": { const g = new Grid(9, 4, 2); g.blob(1.5, 1.5, 0.5, 1.5, 1.5, 0.6, col); g.box(3, 1, 0, 8, 1, 1, col); g.set(7, 0, 0, col); g.set(5, 0, 0, col); return g; }
    case "lock": { const g = new Grid(7, 9, 3); g.box(0, 0, 0, 6, 4, 2, col); g.box(1, 5, 1, 1, 7, 1, "#c8ccd8"); g.box(5, 5, 1, 5, 7, 1, "#c8ccd8"); g.box(1, 8, 1, 5, 8, 1, "#c8ccd8"); g.set(3, 2, 2, DARK); return g; }
    case "chain": { const g = new Grid(9, 3, 9); for (let i = 0; i < 9; i++) { g.set(i, 1, i, "#c8ccd8"); g.set(8 - i, 1, i, "#c8ccd8"); } return g; }
    case "pin": { const g = new Grid(5, 8, 5); g.blob(2, 5, 2, 2, 2, 2, col); for (let y = 0; y < 4; y++) g.set(2, y, 2, col); return g; }
  }
}
export { mix };
