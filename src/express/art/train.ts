// The runaway train, car by car. Each car type is two merged geometries — the painted body (white, tinted per car by
// the instance colour so every region gets its own livery) and the fixed parts in their own colours (iron, wood,
// brass, glass, coal, cargo) — plus a list of deck panels (planks you run on, iron grates, or hidden floors over coal
// and ore) that the game lays as instances with world-mapped textures. Wheels are their own instanced mesh so they
// turn. The locomotive at the front is the finish of every leg.
import { box, cyl, lathe, merge, rbox, rock, shadeY, sph, tor, type G } from "./kit";
import { CAR_DECK, CAR_LEN, type CarType } from "../const";

export interface DeckPanel { x0: number; x1: number; z0: number; z1: number; y: number; kind: "planks" | "grate" | "hay" | "hidden" }
export interface CarModel { type: CarType; paint: G; fixed: G; deck: DeckPanel[]; wheels: { x: number; z: number; r: number }[]; len: number }

const W = "#FFFFFF", IRON = "#34343C", IRON2 = "#4A4A54", BRASS = "#E8C060", WOOD = "#B8743E", WOOD2 = "#8A5A30", GLASS = "#9AC8E8";

function bogies(L: number, out: G[], wheels: CarModel["wheels"], r = 0.45) {
  for (const s of [-1, 1]) {
    const z = s * (L / 2 - 2.3);
    out.push(rbox(2.5, 0.42, 2.7, 0.08, IRON, 0, 0.78, z), box(2.7, 0.1, 0.5, IRON2, 0, 1.02, z), cyl(0.14, 0.14, 0.32, "#6A6A74", 1.05, 0.95, z, 0, 0, 0, 10), cyl(0.14, 0.14, 0.32, "#6A6A74", -1.05, 0.95, z, 0, 0, 0, 10));
    for (const dz of [-0.85, 0.85]) for (const x of [-1.08, 1.08]) wheels.push({ x, z: z + dz, r });
  }
}
function frame(L: number, out: G[]) {
  out.push(box(3.6, 0.3, L - 0.2, IRON, 0, 1.26, 0));
  for (const s of [-1, 1]) out.push(rbox(0.36, 0.3, 0.6, 0.06, IRON2, 0, 1.22, s * (L / 2 + 0.15)), cyl(0.12, 0.12, 0.5, IRON, 0, 1.2, s * (L / 2 + 0.45), Math.PI / 2, 0, 0, 10));
}
function ladder(x: number, z: number, y0: number, y1: number, out: G[]) {
  out.push(box(0.05, y1 - y0, 0.05, IRON2, x, (y0 + y1) / 2, z - 0.22), box(0.05, y1 - y0, 0.05, IRON2, x, (y0 + y1) / 2, z + 0.22));
  for (let y = y0 + 0.25; y < y1; y += 0.38) out.push(box(0.05, 0.04, 0.48, IRON2, x, y, z));
}
function emblem(x: number, y: number, z: number, side: number, out: G[]) {
  out.push(cyl(0.42, 0.42, 0.04, "#F2E0B0", x, y, z, 0, 0, Math.PI / 2, 20), tor(0.42, 0.04, BRASS, x + side * 0.02, y, z, 0, Math.PI / 2), cyl(0.16, 0.16, 0.05, "#C8463A", x + side * 0.02, y, z, 0, 0, Math.PI / 2, 8));
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; out.push(box(0.05, 0.1, 0.08, "#C8463A", x + side * 0.02, y + Math.cos(a) * 0.22, z + Math.sin(a) * 0.22)); }
}
const planks = (L: number, y: number, w = 4.2): DeckPanel => ({ x0: -w / 2, x1: w / 2, z0: -L / 2, z1: L / 2, y, kind: "planks" });

export function carModel(type: CarType): CarModel {
  const L = CAR_LEN[type], D = CAR_DECK[type];
  const P: G[] = [], F: G[] = [], deck: DeckPanel[] = [], wheels: CarModel["wheels"] = [];
  if (type !== "loco") { bogies(L, F, wheels); frame(L, F); }
  switch (type) {
    case "box": case "mail": {
      // the body: planked sides with ribs, a sliding door with braces on each side
      P.push(shadeY(box(3.9, 2.5, L - 0.2, W, 0, 2.66, 0), 1.4, 3.9, 0.7));
      for (let z = -L / 2 + 0.6; z <= L / 2 - 0.5; z += 1.1) for (const s of [-1, 1]) P.push(box(0.1, 2.5, 0.12, "#D8D8D8", s * 1.98, 2.66, z));
      for (const s of [-1, 1]) {
        P.push(box(0.12, 2.1, 2.3, "#E8E8E8", s * 2.0, 2.58, 0.3), box(0.14, 0.12, 2.3, "#C8C8C8", s * 2.03, 3.0, 0.3), box(0.14, 0.12, 2.3, "#C8C8C8", s * 2.03, 2.1, 0.3));
        F.push(box(0.1, 0.1, 5, IRON, s * 2.06, 3.7, 0.3), box(0.1, 0.08, 5, IRON, s * 2.06, 1.55, 0.3), rbox(0.08, 0.5, 0.08, 0.03, BRASS, s * 2.1, 2.6, -0.8));
        ladder(s * 2.05, L / 2 - 0.5, 1.5, 3.9, F); ladder(s * 2.05, -L / 2 + 0.5, 1.5, 3.9, F);
        emblem(s * 2.0, 2.7, -L / 4 - 0.6, s, F);
        if (type === "mail") for (const z of [L / 4 + 1.4, L / 4 + 2.2]) F.push(box(0.08, 0.5, 0.08, IRON, s * 2.15, 3.2, z), sph(0.32, "#C8B48A", s * 2.32, 2.7, z, 1, 1.4, 1), tor(0.1, 0.03, "#8A6A3A", s * 2.32, 3.2, z, 0, Math.PI / 2));
      }
      P.push(box(4.0, 0.14, L, "#C8C8C8", 0, 3.88, 0));
      F.push(box(4.3, 0.08, 0.12, IRON, 0, 3.95, L / 2 - 0.06), box(4.3, 0.08, 0.12, IRON, 0, 3.95, -L / 2 + 0.06));
      F.push(tor(0.28, 0.035, IRON2, 1.4, 4.45, L / 2 - 0.25, 0, 0, 0), cyl(0.03, 0.03, 0.5, IRON2, 1.4, 4.2, L / 2 - 0.25));
      deck.push({ ...planks(L, D) }, { x0: -1.7, x1: 1.7, z0: -L / 2 + 1.8, z1: -L / 2 + 4.2, y: D + 0.005, kind: "grate" }, { x0: -1.7, x1: 1.7, z0: L / 2 - 4.2, z1: L / 2 - 1.8, y: D + 0.005, kind: "grate" });
      break;
    }
    case "flat": {
      P.push(shadeY(box(3.9, 0.45, L - 0.2, W, 0, 1.55, 0), 1.3, 1.8, 0.7));
      for (let z = -L / 2 + 1; z < L / 2; z += 1.6) for (const s of [-1, 1]) F.push(box(0.12, 0.5, 0.12, IRON2, s * 1.98, 1.6, z));
      // the cargo: two lashed stacks of crates and lumber, their tops the walkway
      const half = (L - 1.2) / 2;
      for (const s of [-1, 1]) {
        const z = s * (half / 2 + 0.3);
        if (s < 0) {
          for (let k = 0; k < 4; k++) for (let j = 0; j < 3; j++) F.push(cyl(0.38, 0.38, half - 0.1, k % 2 ? "#9A6A3A" : "#A8783E", -1.5 + k, 2.15 + j * 0.62, z, Math.PI / 2, 0, 0, 12), cyl(0.3, 0.3, half - 0.05, "#E8C890", -1.5 + k, 2.15 + j * 0.62, z, Math.PI / 2, 0, 0, 12));
          F.push(box(4.0, 0.2, half, WOOD2, 0, 3.86, z));
        } else {
          F.push(rbox(4.0, 2.2, half, 0.05, WOOD, 0, 2.86, z));
          for (const zz of [-half / 2 + 0.1, half / 2 - 0.1, 0]) F.push(box(4.05, 2.24, 0.14, WOOD2, 0, 2.86, z + zz));
          for (const xx of [-1.95, 1.95]) for (const zz of [-half / 3, half / 3]) F.push(box(0.12, 2.24, 0.14, WOOD2, xx, 2.86, z + zz));
        }
        F.push(box(4.1, 0.06, 0.12, "#2A2A30", 0, 3.98, z - half / 4), box(4.1, 0.06, 0.12, "#2A2A30", 0, 3.98, z + half / 4));
        deck.push({ x0: -2.0, x1: 2.0, z0: z - half / 2, z1: z + half / 2, y: D, kind: "planks" });
      }
      break;
    }
    case "tank": {
      P.push(shadeY(cyl(1.38, 1.38, L - 1.2, W, 0, 2.5, 0, Math.PI / 2, 0, 0, 28), 1.1, 3.9, 0.65));
      for (const s of [-1, 1]) P.push(sph(1.38, W, 0, 2.5, s * (L / 2 - 0.6), 1, 1, 0.35, 24));
      for (const z of [-L / 3, 0, L / 3]) F.push(tor(1.4, 0.06, IRON, 0, 2.5, z, 0, 0, 0));
      for (const s of [-1, 1]) F.push(box(0.12, 2.6, 0.12, IRON2, s * 1.95, 2.7, L / 2 - 1.2), box(0.12, 2.6, 0.12, IRON2, s * 1.95, 2.7, -L / 2 + 1.2), box(0.12, 2.6, 0.12, IRON2, s * 1.95, 2.7, 0));
      F.push(box(4.1, 0.1, L - 0.4, IRON, 0, 3.86, 0));
      for (const s of [-1, 1]) F.push(box(0.06, 0.32, L - 0.6, IRON2, s * 2.12, 4.12, 0));
      emblem(1.4, 2.5, -L / 4, 1, F); emblem(-1.4, 2.5, -L / 4, -1, F);
      deck.push({ x0: -2.05, x1: 2.05, z0: -L / 2 + 0.2, z1: L / 2 - 0.2, y: D, kind: "grate" });
      break;
    }
    case "cattle": {
      // slatted sides you can see through, fence rails above the straw floor
      P.push(box(3.9, 0.4, L - 0.2, W, 0, 1.6, 0));
      for (const s of [-1, 1]) {
        for (let y = 1.95; y < 4.4; y += 0.42) P.push(box(0.1, 0.22, L - 0.3, "#E4E4E4", s * 1.98, y, 0));
        for (let z = -L / 2 + 0.3; z <= L / 2 - 0.2; z += 1.6) P.push(box(0.16, 2.9, 0.16, "#C8C8C8", s * 2.0, 2.9, z));
      }
      F.push(box(3.8, 0.2, L - 0.4, WOOD2, 0, 3.4, 0));
      for (let i = 0; i < 26; i++) { const x = (i % 2 ? 1 : -1) * (1.2 + (i * 0.37) % 0.6), z = -L / 2 + 0.6 + ((i * 1.31) % (L - 1.2)); F.push(sph(0.35, i % 3 ? "#E8C860" : "#D8B048", x, 3.5, z, 1.2, 0.35, 1)); }
      deck.push({ x0: -1.9, x1: 1.9, z0: -L / 2, z1: L / 2, y: D, kind: "hay" });
      break;
    }
    case "gondola": {
      P.push(shadeY(box(3.9, 1.6, L - 0.2, W, 0, 2.2, 0), 1.4, 3.0, 0.7));
      for (let z = -L / 2 + 0.7; z <= L / 2 - 0.6; z += 1.3) for (const s of [-1, 1]) P.push(box(0.12, 1.6, 0.14, "#D0D0D0", s * 1.98, 2.2, z));
      // the ore heap: rocks and glinting nuggets
      for (let i = 0; i < 18; i++) {
        const x = -1.4 + (i % 4) * 0.95, z = -L / 2 + 1 + Math.floor(i / 4) * 2.4 + (i % 2) * 0.6;
        F.push(rock(0.55 + (i % 3) * 0.12, "#7A6A5A", "#5A4A3E", i * 7 + 1, 0.7, 1));
        const last = F[F.length - 1]; last.translate(x, 3.15, z);
        if (i % 3 === 0) { F.push(rock(0.2, "#FFD040", "#C89A20", i + 50, 0.9, 1)); F[F.length - 1].translate(x + 0.3, 3.55, z + 0.4); }
      }
      deck.push({ x0: -2.0, x1: 2.0, z0: -L / 2, z1: L / 2, y: D, kind: "hidden" });
      break;
    }
    case "coach": {
      P.push(shadeY(box(3.9, 2.5, L - 0.4, W, 0, 2.66, 0), 1.4, 3.9, 0.72));
      for (const s of [-1, 1]) {
        P.push(box(0.12, 0.25, L - 0.5, "#D0D0D0", s * 1.98, 1.6, 0), box(0.12, 0.16, L - 0.5, "#D0D0D0", s * 1.98, 3.75, 0));
        for (let z = -L / 2 + 1.4; z < L / 2 - 1; z += 1.25) F.push(rbox(0.06, 0.85, 0.78, 0.05, GLASS, s * 1.99, 2.95, z), box(0.07, 0.95, 0.06, "#2A2A30", s * 2.0, 2.95, z + 0.42));
        F.push(box(0.08, 0.06, L - 0.6, BRASS, s * 2.02, 3.48, 0));
      }
      F.push(at2(cyl(2.05, 2.05, L - 0.3, "#5A5A64", 0, 0, 0, Math.PI / 2, 0, 0, 24), 0, 3.0, 0, 1, 0.55));
      F.push(box(1.3, 0.3, L - 2, "#6A6A74", 0, 4.05, 0));
      for (let z = -L / 2 + 2; z < L / 2 - 1; z += 3) for (const s of [-1, 1]) F.push(rbox(0.36, 0.14, 0.5, 0.05, "#4A4A52", s * 0.95, 4.12, z));
      for (const s of [-1, 1]) F.push(box(3.2, 2.6, 0.5, "#3A3A42", 0, 2.6, s * (L / 2 - 0.05)));
      deck.push({ x0: -2.0, x1: 2.0, z0: -L / 2 + 0.2, z1: L / 2 - 0.2, y: D, kind: "planks" });
      break;
    }
    case "crane": {
      P.push(shadeY(box(3.9, 0.5, L - 0.2, W, 0, 1.6, 0), 1.3, 1.9, 0.7));
      for (const s of [-1, 1]) for (let z = -L / 2 + 1; z < L / 2; z += 2.2) F.push(box(0.3, 2.2, 0.3, IRON, s * 1.85, 2.9, z));
      F.push(box(4.1, 0.18, L - 0.2, IRON2, 0, 3.86, 0));
      // the crane: a turntable and mast at the side, a cab with a counterweight
      F.push(cyl(0.9, 0.9, 0.3, IRON, 2.6, 4.1, 0, 0, 0, 0, 20), box(0.5, 3.6, 0.5, "#C83A2A", 2.6, 5.9, 0), rbox(1.2, 1.3, 1.6, 0.1, "#E8B030", 3.1, 4.8, 0), box(0.06, 0.5, 0.9, GLASS, 2.48, 5.0, 0), box(1.0, 0.8, 1.0, IRON, 3.3, 4.4, -0.6));
      for (let y = 4.4; y < 7.6; y += 0.6) F.push(box(0.56, 0.06, 0.56, IRON, 2.6, y, 0));
      deck.push({ x0: -2.1, x1: 2.1, z0: -L / 2, z1: L / 2, y: D, kind: "planks" });
      break;
    }
    case "caboose": {
      P.push(shadeY(box(3.9, 2.4, L - 2.4, W, 0, 2.6, 0), 1.4, 3.8, 0.72));
      for (const s of [-1, 1]) {
        F.push(rbox(0.06, 0.7, 0.7, 0.05, GLASS, s * 1.98, 2.9, -1.2), rbox(0.06, 0.7, 0.7, 0.05, GLASS, s * 1.98, 2.9, 1.2));
        F.push(box(3.9, 0.16, 1.1, WOOD2, 0, 1.55, s * (L / 2 - 0.55)), box(3.9, 0.06, 0.06, BRASS, 0, 2.5, s * (L / 2 - 0.1)));
        for (const x of [-1.9, 1.9]) F.push(box(0.06, 1.0, 0.06, BRASS, x, 2.05, s * (L / 2 - 0.1)));
        emblem(s * 1.98, 2.6, 0, s, F);
      }
      // the cupola in the middle of the roof (the middle lane is blocked here)
      P.push(rbox(1.9, 1.3, 2.6, 0.08, W, 0, 4.6, 0));
      F.push(box(2.3, 0.14, 3.0, "#3A3A42", 0, 5.3, 0), rbox(0.05, 0.5, 0.8, 0.04, GLASS, 0.97, 4.7, 0), rbox(0.05, 0.5, 0.8, 0.04, GLASS, -0.97, 4.7, 0), cyl(0.12, 0.14, 0.7, IRON, 0.5, 5.6, -0.8, 0, 0, 0, 10));
      P.push(box(4.0, 0.14, L - 2.2, "#C8C8C8", 0, 3.86, 0));
      deck.push({ x0: -2.05, x1: 2.05, z0: -L / 2 + 1.1, z1: L / 2 - 1.1, y: D, kind: "planks" });
      break;
    }
    case "tender": {
      P.push(shadeY(box(3.9, 1.9, L - 0.2, W, 0, 2.3, 0), 1.4, 3.2, 0.7));
      F.push(box(4.0, 0.1, L - 0.1, BRASS, 0, 3.2, 0));
      for (let i = 0; i < 20; i++) { F.push(rock(0.5, "#2A2A30", "#18181C", i * 13 + 2, 0.6, 1)); F[F.length - 1].translate(-1.5 + (i % 4), 3.35, -L / 2 + 0.8 + Math.floor(i / 4) * 1.8); }
      emblem(1.98, 2.3, 0, 1, F); emblem(-1.98, 2.3, 0, -1, F);
      deck.push({ x0: -2.0, x1: 2.0, z0: -L / 2, z1: L / 2, y: D, kind: "hidden" });
      break;
    }
    case "loco": {
      // the locomotive: cab at the back, boiler, domes, bell, smokestack, headlamp, cowcatcher, big drivers
      F.push(box(3.0, 0.5, L, IRON, 0, 1.5, 0), box(4.0, 0.1, L - 2, "#2A2A30", 0, 1.8, 0.5));
      P.push(shadeY(rbox(3.9, 3.1, 4.0, 0.12, W, 0, 3.4, -L / 2 + 2.2), 1.9, 5, 0.75));
      F.push(rbox(4.4, 0.24, 4.6, 0.08, "#2A2A30", 0, 5.05, -L / 2 + 2.2));
      for (const s of [-1, 1]) F.push(rbox(0.06, 1.0, 1.4, 0.05, GLASS, s * 1.96, 3.9, -L / 2 + 2.4));
      F.push(cyl(1.25, 1.25, L - 5.2, "#2A2A30", 0, 3.1, 1.9, Math.PI / 2, 0, 0, 28));
      for (const z of [-0.5, 1.9, 4.3]) F.push(tor(1.27, 0.07, BRASS, 0, 3.1, z, 0, 0, 0));
      F.push(cyl(1.25, 1.25, 0.3, "#3A3A42", 0, 3.1, L / 2 - 0.9, Math.PI / 2, 0, 0, 28), sph(0.3, BRASS, 0, 3.1, L / 2 - 0.7, 1, 1, 0.4));
      F.push(lathe([[0.5, 0], [0.45, 0.4], [0.5, 1.1], [0.85, 1.7], [0.9, 1.9], [0.001, 1.9]], "#2A2A30", 0, 4.1, L / 2 - 2.0, 20));
      F.push(lathe([[0.55, 0], [0.5, 0.3], [0.3, 0.6], [0.001, 0.66]], BRASS, 0, 4.25, 1.4, 18), lathe([[0.45, 0], [0.42, 0.25], [0.25, 0.5], [0.001, 0.55]], BRASS, 0, 4.25, -0.8, 18));
      F.push(lathe([[0.001, 0], [0.18, 0], [0.24, 0.3], [0.04, 0.42], [0.001, 0.42]], BRASS, 0, 4.4, 3.4, 14), box(0.4, 0.06, 0.06, IRON, 0, 4.85, 3.4));
      F.push(rbox(0.6, 0.6, 0.5, 0.08, "#2A2A30", 0, 4.6, L / 2 - 0.5), cyl(0.22, 0.22, 0.1, "#FFF4C0", 0, 4.6, L / 2 - 0.22, Math.PI / 2, 0, 0, 16));
      for (let k = -3; k <= 3; k++) F.push(rbox(0.12, 0.1, 1.4, 0.03, "#C83A2A", k * 0.3, 1.0, L / 2 + 0.55, -0.6, k * 0.12, 0));
      F.push(box(2.2, 0.16, 0.3, "#C83A2A", 0, 1.4, L / 2 + 0.1));
      for (const s of [-1, 1]) {
        F.push(box(0.6, 0.08, L - 5, "#2A2A30", s * 1.6, 2.0, 1.6), box(0.04, 0.6, L - 5.4, BRASS, s * 1.9, 2.35, 1.6));
        for (const z of [-2.6, -0.4, 1.8]) wheels.push({ x: s * 1.6, z, r: 0.95 });
        for (const z of [L / 2 - 1.8, L / 2 - 3.2]) wheels.push({ x: s * 1.4, z, r: 0.5 });
        F.push(box(0.12, 0.16, 4.6, "#B8BCC8", s * 1.78, 1.05, -0.4));
        F.push(cyl(0.45, 0.45, 1.3, "#2A2A30", s * 1.35, 1.6, L / 2 - 2.5, Math.PI / 2, 0, 0, 14));
      }
      deck.push({ x0: -2.0, x1: 2.0, z0: -L / 2 + 0.2, z1: -L / 2 + 4.2, y: D, kind: "hidden" });
      break;
    }
  }
  return { type, paint: P.length ? merge(P) : merge([box(0.01, 0.01, 0.01, W)]), fixed: merge(F), deck, wheels, len: L };
}
// scale a geometry about its centre and move it (for the coach roof's flattened cylinder)
function at2(g: G, x: number, y: number, z: number, sx: number, sy: number): G { g.scale(sx, sy, 1); g.translate(x, y, z); return g; }

/** a wheel: red spoked disc with a dark tyre and a brass hub (axis along x) */
export function wheelGeo(): G {
  const parts: G[] = [cyl(1, 1, 0.16, "#2A2A30", 0, 0, 0, 0, 0, Math.PI / 2, 22), cyl(0.82, 0.82, 0.2, "#C83A2A", 0, 0, 0, 0, 0, Math.PI / 2, 22), cyl(0.2, 0.2, 0.3, BRASS, 0, 0, 0, 0, 0, Math.PI / 2, 12)];
  for (let k = 0; k < 6; k++) parts.push(box(0.22, 1.5, 0.12, "#8A2420", 0, 0, 0, 0).rotateX((k / 6) * Math.PI));
  parts.push(cyl(0.09, 0.09, 0.26, "#F2E8C8", 0, 0.55, 0, 0, 0, Math.PI / 2, 8));
  return merge(parts);
}
/** the side rods that join the big drivers (one per side; moved each frame) */
export function rodGeo(): G { return merge([rbox(0.08, 0.14, 4.6, 0.05, "#B8BCC8", 0, 0, 0), cyl(0.12, 0.12, 0.12, BRASS, 0, 0, -2.2, 0, 0, Math.PI / 2, 10), cyl(0.12, 0.12, 0.12, BRASS, 0, 0, 0, 0, 0, Math.PI / 2, 10), cyl(0.12, 0.12, 0.12, BRASS, 0, 0, 2.2, 0, 0, Math.PI / 2, 10)]); }
/** a unit deck panel (1 × 1 m, 0.14 thick), scaled per panel */
export function deckGeo(): G { return box(1, 0.14, 1, "#FFFFFF", 0, -0.07, 0); }
