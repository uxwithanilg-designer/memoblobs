// Honk Out — making a parking lot that can always be solved. Cars are placed one by one, each only where its own way
// out (straight ahead to the lot's edge) is clear of the cars placed before it — so driving them out in the reverse
// order always works — and each new car is put, where it can be, right in the way of earlier ones, so the lot knots
// up. The passenger queue is then built from that solution in small windows (never more cars than the pickup bays
// can hold at once), so the queue is always solvable too. Sleepy drivers, locked cars and their keys, coins and the
// VIP limo are added the same safe way.
import { Rng } from "./core";
import type { LotSpec } from "./stages";
import { VSPEC, type VType } from "./models";

/** N, E, S, W on the grid (y grows to the south) */
export const DIRS: readonly [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export const VIP_COLOR = -1;

export interface PCar {
  id: number; type: VType; len: number; seats: number;
  /** index into COLORS, or VIP_COLOR */
  color: number; dir: number;
  /** the rearmost cell */
  x: number; y: number;
  sleepy: boolean; locked: boolean; key: boolean;
}
export interface LotData { w: number; h: number; cars: PCar[]; cones: { x: number; y: number }[]; coins: { x: number; y: number }[]; queue: number[]; bays: number }

export function cellsOf(c: { x: number; y: number; dir: number; len: number }): [number, number][] {
  const [dx, dy] = DIRS[c.dir];
  const out: [number, number][] = [];
  for (let i = 0; i < c.len; i++) out.push([c.x + dx * i, c.y + dy * i]);
  return out;
}
/** the cells from just in front of the car to the lot's edge */
export function pathOf(c: { x: number; y: number; dir: number; len: number }, w: number, h: number): [number, number][] {
  const [dx, dy] = DIRS[c.dir];
  const out: [number, number][] = [];
  let x = c.x + dx * c.len, y = c.y + dy * c.len;
  while (x >= 0 && y >= 0 && x < w && y < h) { out.push([x, y]); x += dx; y += dy; }
  return out;
}

export function makeLot(spec: LotSpec, vehicles: VType[], seed: number): LotData {
  const r = new Rng(seed);
  const { w, h } = spec;
  const grid = new Int16Array(w * h).fill(-1);
  const at = (x: number, y: number) => grid[y * w + x];
  const cones: { x: number; y: number }[] = [];
  for (let i = 0; i < spec.cones; i++) { const x = r.int(1, w - 2), y = r.int(1, h - 2); if (at(x, y) === -1) { grid[y * w + x] = -2; cones.push({ x, y }); } }
  const byLen = (len: number) => { const v = vehicles.filter((t) => VSPEC[t].len === len); return v.length ? r.pick(v) : len === 3 ? "bus" : len === 1 ? "mini" : "sedan"; };
  const cars: PCar[] = [];
  let tries = 0;
  while (cars.length < spec.cars && tries < spec.cars * 50) {
    tries++;
    let best: PCar | null = null, bestScore = -1;
    for (let k = 0; k < 10; k++) {
      const roll = r.next();
      const len = roll < spec.long ? 3 : roll < spec.long + 0.14 ? 1 : 2;
      const dir = r.int(0, 3);
      const [dx, dy] = DIRS[dir];
      const x = r.int(0, w - 1), y = r.int(0, h - 1);
      const c = { x, y, dir, len };
      const cells = cellsOf(c);
      if (cells.some(([cx, cy]) => cx < 0 || cy < 0 || cx >= w || cy >= h || at(cx, cy) !== -1)) continue;
      if (pathOf(c, w, h).some(([px, py]) => at(px, py) !== -1)) continue;
      void dx; void dy;
      // how many earlier cars this one would stand in the way of
      let score = r.next() * 0.5;
      for (const o of cars) if (pathOf(o, w, h).some(([px, py]) => cells.some(([cx, cy]) => cx === px && cy === py))) score += 1;
      if (score > bestScore) { bestScore = score; best = { id: 0, type: byLen(len), len, seats: 0, color: 0, dir, x, y, sleepy: false, locked: false, key: false }; }
    }
    if (!best) continue;
    best.id = cars.length;
    best.seats = VSPEC[best.type].seats;
    for (const [cx, cy] of cellsOf(best)) grid[cy * w + cx] = best.id;
    cars.push(best);
  }
  // the solution: the reverse of the placing order
  const order = [...cars].reverse();
  // colours, evenly spread; one limo becomes the VIP car
  const pal: number[] = [];
  for (let i = 0; i < cars.length; i++) pal.push(i % spec.colors);
  r.shuffle(pal);
  cars.forEach((c, i) => { c.color = pal[i]; });
  if (spec.vip && cars.length) {
    // a long car becomes the gold limo (its size never changes, so the lot stays solvable)
    const pick = cars.find((c) => c.len === 3) ?? cars[r.int(0, cars.length - 1)];
    if (pick.len === 3) pick.type = "limo";
    pick.color = VIP_COLOR; pick.seats = VSPEC[pick.type].seats;
  }
  // locked cars and their keys: the key car always leaves before the locked one
  for (let i = 0; i < spec.locked; i++) {
    const li = r.int(Math.min(order.length - 1, 2), order.length - 1), ki = r.int(0, Math.max(0, li - 1));
    const L = order[li], K = order[ki];
    if (L && K && L !== K && !L.locked && !L.key && !K.locked) { L.locked = true; K.key = true; }
  }
  for (let i = 0; i < spec.sleepy; i++) { const c = cars[r.int(0, cars.length - 1)]; if (c && !c.locked) c.sleepy = true; }
  // the queue, window by window along the solution
  const win = Math.max(1, spec.bays - 2);
  const queue: number[] = [];
  for (let i = 0; i < order.length; i += win) {
    const chunk: number[] = [];
    for (const c of order.slice(i, i + win)) for (let s = 0; s < c.seats; s++) chunk.push(c.color);
    queue.push(...r.shuffle(chunk));
  }
  // coins on the ways out
  const coins: { x: number; y: number }[] = [];
  // only free cells some car drives over on its way out, so every coin can be collected
  const spots = new Set<number>();
  for (const c of cars) for (const [px, py] of pathOf(c, w, h)) if (at(px, py) === -1) spots.add(py * w + px);
  const list = r.shuffle([...spots]);
  for (let i = 0; i < Math.min(spec.coins, list.length); i++) coins.push({ x: list[i] % w, y: Math.floor(list[i] / w) });
  return { w, h, cars, cones, coins, queue, bays: spec.bays };
}
