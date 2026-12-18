// Thunderback city layout: one long boulevard per stage running north (-z) through the sectors, side avenues, cross
// streets at every block, two rows of blocks each side filled with buildings of the region's styles (towers, offices,
// apartments, houses, shops, factories, glass towers, temples), crowned landmarks, robot shield towers, street props,
// traffic lanes and the energy gates that close each sector. Seeded from the stage, so the same stage is the same city.
import type { RegionDef, Style } from "./data";
import type { SectorKind, StagePlan } from "./stages";

export const SEG = 5; // one building segment (a band of floors) is 5 m tall
export const BLVD = 9; // half-width of the boulevard road
export const WALK = 4; // sidewalk width
export const BLOCK_W = 34; // a block's width (x)
export const AVE = 6; // half-width of the side avenues
export const BLOCK_L = 40; // a block's length (z)
export const CROSS = 12; // cross street width (z)
export const STEP = BLOCK_L + CROSS;
export const EDGE = BLVD + WALK + BLOCK_W + AVE * 2 + BLOCK_W + WALK; // the city's half-width

export interface Building {
  i: number; x: number; z: number; w: number; d: number; style: Style | "landmark" | "gen"; segs: number; max: number; hp: number; segHp: number;
  color: number; roof: number; sector: number; crown: boolean; gen: boolean; dead: boolean; collapse: number; tilt: number; shake: number; lit: number;
}
export interface Lane { axis: 0 | 2; fixed: number; a: number; b: number; dir: 1 | -1; speed: number; sector: number }
export interface Prop { kind: PropKind; x: number; z: number; rot: number; alive: boolean; sector: number }
export type PropKind = "tree" | "lamp" | "light" | "bench" | "hydrant" | "stop" | "billboard" | "kiosk" | "palm" | "pine" | "lantern" | "crate";
export interface SectorArea { i: number; kind: SectorKind; z0: number; z1: number; gateZ: number; plaza: boolean }
export interface City {
  buildings: Building[]; lanes: Lane[]; props: Prop[]; sectors: SectorArea[]; length: number; start: { x: number; z: number };
  roofs: { x: number; z: number; b: number }[]; spawns: { x: number; z: number; sector: number }[];
}

const rng = (seed: number) => { let s = seed % 2147483647 || 11; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; };

/** the building styles that fit a lot of this size, tallness from the region */
function segsFor(style: Style, r: () => number, tall: number, deep: number) {
  const base: Record<Style, [number, number]> = { tower: [7, 15], office: [4, 8], apart: [4, 9], house: [1, 2], shop: [1, 2], factory: [1, 3], glass: [8, 18], temple: [2, 4] };
  const [a, b] = base[style];
  const k = style === "house" || style === "shop" || style === "temple" ? 1 : tall * (0.75 + deep * 0.35);
  return Math.max(1, Math.round((a + r() * (b - a)) * k));
}

export function buildCity(plan: StagePlan): City {
  const reg: RegionDef = plan.region, r = rng(plan.seed + 5);
  const buildings: Building[] = [], lanes: Lane[] = [], props: Prop[] = [], sectors: SectorArea[] = [], roofs: City["roofs"] = [], spawns: City["spawns"] = [];
  const START = 46; // the start plaza: z from +46 down to 0
  let z = 0;
  const innerX0 = BLVD + WALK, innerX1 = innerX0 + BLOCK_W, outerX0 = innerX1 + AVE * 2, outerX1 = outerX0 + BLOCK_W;
  const addB = (b: Omit<Building, "i" | "hp" | "max" | "dead" | "collapse" | "tilt" | "shake" | "lit">) => {
    const nb: Building = { ...b, i: buildings.length, hp: b.segs * b.segHp, max: b.segs, dead: false, collapse: 0, tilt: 0, shake: 0, lit: r() };
    buildings.push(nb); return nb;
  };
  const segHpOf = (style: string) => (style === "house" || style === "shop" ? 70 : style === "factory" ? 110 : style === "glass" || style === "tower" ? 95 : 85) * (1 + plan.n * 0.0025);
  plan.sectors.forEach((sp, si) => {
    const z0 = z, nb = sp.blocks, boss = sp.kind === "boss";
    const len = nb * STEP;
    const z1 = z0 - len;
    sectors.push({ i: si, kind: sp.kind, z0, z1, gateZ: z1 + CROSS / 2, plaza: boss });
    const sr = rng(sp.seed);
    // crowned landmarks and shield towers go on the inner lots by the boulevard, where you can see them
    let crowns = sp.crowns, gens = sp.towers;
    for (let bi = 0; bi < nb; bi++) {
      const bz0 = z0 - bi * STEP - CROSS, bz1 = bz0 - BLOCK_L; // block z span (bz0 > bz1)
      for (const side of [-1, 1] as const) {
        for (const row of [0, 1] as const) {
          const x0 = row === 0 ? innerX0 : outerX0, x1 = row === 0 ? innerX1 : outerX1;
          if (boss && row === 0) {
            // the titan's plaza: open ground by the boulevard with a fountain ring of trees
            for (let k = 0; k < 4; k++) props.push({ kind: reg.id === "tropic" ? "palm" : reg.id === "frost" ? "pine" : "tree", x: side * (x0 + 6 + k * 7), z: bz0 - 6, rot: 0, alive: true, sector: si });
            continue;
          }
          // split the block into lots: 2 or 3 across, 2 or 3 deep
          const nx = sr() < 0.5 ? 2 : 3, nz = sr() < 0.45 ? 2 : 3;
          const lw = (x1 - x0) / nx, ld = (bz0 - bz1) / nz;
          for (let ix = 0; ix < nx; ix++) for (let iz = 0; iz < nz; iz++) {
            const cx = side * (x0 + lw * (ix + 0.5)), cz = bz0 - ld * (iz + 0.5);
            const front = row === 0 && ix === 0, deep = row === 1 ? 1 : ix / Math.max(1, nx - 1) * 0.5;
            if (crowns > 0 && front && iz === 1 && side === (crowns % 2 ? -1 : 1)) {
              crowns--;
              const w = Math.min(lw, ld) * 0.95;
              addB({ x: cx, z: cz, w, d: w, style: "landmark", segs: 10 + Math.floor(sr() * 5), segHp: 160 * (1 + plan.n * 0.003), color: 0, roof: 0, sector: si, crown: true, gen: false });
              continue;
            }
            if (gens > 0 && row === 0 && (ix === nx - 1 || iz === 0) && sr() < 0.6) {
              gens--;
              addB({ x: cx, z: cz, w: 7, d: 7, style: "gen", segs: 4, segHp: 140 * (1 + plan.n * 0.003), color: 0, roof: 0, sector: si, crown: false, gen: true });
              continue;
            }
            if (sr() < 0.1) { props.push({ kind: reg.id === "tropic" || reg.id === "dunes" ? "palm" : reg.id === "frost" ? "pine" : "tree", x: cx, z: cz, rot: sr() * 6, alive: true, sector: si }); continue; }
            const style = reg.styles[Math.floor(sr() * reg.styles.length)];
            const fw = Math.max(6, lw - 2 - sr() * 3), fd = Math.max(6, ld - 2 - sr() * 3);
            const segs = segsFor(style, sr, reg.tall, deep);
            const b = addB({ x: cx, z: cz, w: style === "house" ? Math.min(fw, 11) : fw, d: style === "house" ? Math.min(fd, 11) : fd, style, segs, segHp: segHpOf(style), color: Math.floor(sr() * reg.walls.length), roof: Math.floor(sr() * reg.roofs.length), sector: si, crown: false, gen: false });
            if (b.segs <= 3 && sr() < 0.5) roofs.push({ x: b.x, z: b.z, b: b.i });
          }
        }
      }
    }
    // spawn points for the army: the cross streets and avenues of the sector
    for (let bi = 0; bi <= nb; bi++) {
      const cz = z0 - bi * STEP - CROSS / 2;
      for (const x of [-EDGE + 6, -(innerX1 + AVE), innerX1 + AVE, EDGE - 6]) spawns.push({ x, z: cz, sector: si });
    }
    // street props along the boulevard sidewalks
    for (let pz = z0 - 6; pz > z1 + 4; pz -= 9 + sr() * 4) {
      const inCross = ((z0 - pz) % STEP) < CROSS + 1;
      for (const side of [-1, 1]) {
        const x = side * (BLVD + 1.6);
        if (inCross) { if (sr() < 0.5) props.push({ kind: "light", x: side * (BLVD + 0.8), z: pz, rot: side > 0 ? Math.PI : 0, alive: true, sector: si }); continue; }
        const k = sr();
        const kind: PropKind = k < 0.36 ? (reg.id === "tropic" || reg.id === "dunes" ? "palm" : reg.id === "frost" ? "pine" : reg.id === "sakura" ? "lantern" : "tree") : k < 0.62 ? "lamp" : k < 0.7 ? "bench" : k < 0.76 ? "hydrant" : k < 0.82 ? "stop" : k < 0.9 ? "kiosk" : "billboard";
        props.push({ kind, x: kind === "billboard" ? side * (BLVD + WALK - 0.6) : x, z: pz, rot: side > 0 ? -Math.PI / 2 : Math.PI / 2, alive: true, sector: si });
      }
    }
    // supply crates on the boulevard and the plazas
    for (let k = 0; k < 2 + nb; k++) props.push({ kind: "crate", x: (sr() - 0.5) * BLVD * 1.4, z: z0 - CROSS - sr() * (len - CROSS * 2), rot: sr() * 6, alive: true, sector: si });
    z = z1;
  });
  const length = -z;
  // traffic lanes: four on the boulevard, two on each avenue, two on every cross street
  for (const [x, dir] of [[-6.6, 1], [-2.4, 1], [2.4, -1], [6.6, -1]] as [number, 1 | -1][]) lanes.push({ axis: 2, fixed: x, a: START - 4, b: -length + 4, dir, speed: 7 + r() * 3, sector: -1 });
  for (const side of [-1, 1]) for (const [o, dir] of [[-2.4, 1], [2.4, -1]] as [number, 1 | -1][]) lanes.push({ axis: 2, fixed: side * (innerX1 + AVE) + o, a: START - 4, b: -length + 4, dir, speed: 6 + r() * 2, sector: -1 });
  for (let k = 0; ; k++) {
    const cz = -k * STEP - CROSS / 2; if (cz < -length) break;
    const si = Math.max(0, sectors.findIndex((s) => cz <= s.z0 && cz >= s.z1));
    lanes.push({ axis: 0, fixed: cz - 2.4, a: -EDGE + 2, b: EDGE - 2, dir: 1, speed: 6 + r() * 3, sector: si });
    lanes.push({ axis: 0, fixed: cz + 2.4, a: -EDGE + 2, b: EDGE - 2, dir: -1, speed: 6 + r() * 3, sector: si });
  }
  // the start plaza: a few trees and lamps around where you land
  for (const side of [-1, 1]) for (let k = 0; k < 3; k++) props.push({ kind: k === 1 ? "lamp" : reg.id === "tropic" ? "palm" : "tree", x: side * (BLVD + 2), z: 12 + k * 10, rot: 0, alive: true, sector: 0 });
  return { buildings, lanes, props, sectors, length, start: { x: 0, z: 30 }, roofs, spawns };
}
