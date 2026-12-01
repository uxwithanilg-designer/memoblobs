// Where every card sits: the columns across the table (cards overlapping just enough to show their index strip,
// squeezing together when a column grows long), the finished runs and the stock. Portrait phones keep a bottom band
// for the stock and runs (there is height to spare); landscape screens put them in side gutters, so the columns can
// use the whole height.
import type { Card, Game } from "../rules";

export interface Geo {
  W: number; H: number; n: number; cw: number; ch: number; gap: number; x0: number; top: number; bottom: number;
  band: number; portrait: boolean; side: boolean; gutter: number; stock: { x: number; y: number }; found: { x: number; y: number };
  dd: number; du: number;
}
export interface Pos { x: number; y: number; face: boolean; z: number; s: number }
export const PILE_S = 0.62;

export function geometry(W: number, H: number, n: number): Geo {
  const portrait = H > W * 1.05;
  const side = !portrait;
  const top = portrait ? 112 : 58;
  const pad = portrait ? 6 : 10;
  const gapF = portrait ? 0.08 : 0.12;
  const gutter = side ? Math.max(58, Math.min(120, W * 0.085)) : 0;
  let cw = (W - pad * 2 - gutter * 2) / (n + (n - 1) * gapF);
  cw = Math.min(cw, portrait ? 80 : 104, (H - top) / (portrait ? 4.4 : 3.2));
  const ch = cw * 1.4;
  const gap = cw * gapF;
  const x0 = (W - (n * cw + (n - 1) * gap)) / 2 + cw / 2;
  const band = side ? 0 : Math.max(62, ch * PILE_S + 18);
  const bottom = H - (side ? 8 : band);
  const py = side ? H - 12 - (ch * PILE_S) / 2 : H - band / 2 - 2;
  return {
    W, H, n, cw, ch, gap, x0, top, bottom, band, portrait, side, gutter,
    stock: side ? { x: W - pad - gutter / 2, y: py } : { x: W - pad - cw * 0.5 - 6, y: py },
    found: side ? { x: pad + gutter / 2, y: py } : { x: pad + cw * 0.5 + 6, y: py },
    dd: ch * (portrait ? 0.15 : 0.12), du: ch * (portrait ? 0.36 : 0.27),
  };
}

export const colX = (g: Geo, i: number) => g.x0 + i * (g.cw + g.gap);

/** the vertical step for face-down and face-up cards in a column so it fits above the bottom */
export function steps(g: Geo, down: number, up: number): [number, number] {
  let dd = g.dd, du = g.du;
  const room = g.bottom - g.top - g.ch - 6;
  const need = (k1: number, k2: number) => down * k1 + Math.max(0, up - 1) * k2;
  if (need(dd, du) > room) {
    dd = Math.max(g.ch * 0.05, Math.min(dd, (room - Math.max(0, up - 1) * du) / Math.max(1, down)));
    if (need(dd, du) > room) du = Math.max(g.ch * 0.19, (room - down * dd) / Math.max(1, up - 1));
  }
  return [dd, du];
}

export function layoutColumns(g: Geo, game: Game, out: Map<Card, Pos>) {
  game.cols.forEach((col, i) => {
    const x = colX(g, i);
    const [dd, du] = steps(g, col.down.length, col.up.length);
    let y = g.top + g.ch / 2;
    let z = 10;
    col.down.forEach((c) => { out.set(c, { x, y, face: false, z: z++, s: 1 }); y += dd; });
    col.up.forEach((c) => { out.set(c, { x, y, face: true, z: z++, s: 1 }); y += du; });
  });
}

/** the stock: one card back per deal left, fanned to the left (or upwards in a side gutter) */
export function layoutStock(g: Geo, stock: Card[], n: number, out: Map<Card, Pos>) {
  const deals = Math.ceil(stock.length / n);
  stock.forEach((c, k) => {
    const pile = Math.floor((stock.length - 1 - k) / n);
    const off = deals - 1 - pile;
    out.set(c, g.side
      ? { x: g.stock.x, y: g.stock.y - off * g.ch * 0.12, face: false, z: 1 + k, s: PILE_S }
      : { x: g.stock.x - off * g.cw * 0.2, y: g.stock.y, face: false, z: 1 + k, s: PILE_S });
  });
}
export const stockSpan = (g: Geo, deals: number) => Math.max(0, deals - 1) * (g.side ? g.ch * 0.12 : g.cw * 0.2);

/** the finished runs: each shows its King, fanned to the right (or upwards in a side gutter) */
export function layoutDone(g: Geo, done: Card[][], out: Map<Card, Pos>) {
  done.forEach((run, i) => {
    run.forEach((c, k) => out.set(c, g.side
      ? { x: g.found.x, y: g.found.y - i * g.ch * 0.12, face: true, z: 100 + i * 13 + (12 - k), s: PILE_S }
      : { x: g.found.x + i * g.cw * 0.22, y: g.found.y, face: true, z: 100 + i * 13 + (12 - k), s: PILE_S }));
  });
}
export const doneSpan = (g: Geo, runs: number) => Math.max(0, runs - 1) * (g.side ? g.ch * 0.12 : g.cw * 0.22);
