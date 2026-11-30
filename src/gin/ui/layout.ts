// Where every card sits on the table, for any screen: the opponent's fan at the top, the stock and discard pile in
// the middle, your fan at the bottom (meld groups spaced apart), and the two spreads at a showdown. Positions are card
// centres in px; the table turns them into transforms and CSS transitions do the sliding.
import type { Card } from "../cards";
import type { Meld } from "../melds";

export interface Geo {
  W: number; H: number; cw: number; ch: number; portrait: boolean;
  stock: { x: number; y: number }; pile: { x: number; y: number };
  handY: number; oppY: number; oppS: number; topPad: number;
  rows: [number, number]; showS: number;
}
export interface Pos { x: number; y: number; r: number; s: number; face: boolean; z: number }

export function geometry(W: number, H: number): Geo {
  const portrait = H > W * 1.05;
  const topPad = portrait ? 84 : 56;
  let cw = portrait ? Math.min(100, W / 4.45, (H - topPad) / 5.4) : Math.min(124, (H - topPad) / 4.25, W / 9.5);
  cw = Math.max(46, cw);
  const ch = cw * 1.4;
  const oppS = portrait ? 0.62 : 0.66;
  // portrait: the fan sits under the top bar; landscape: between the badge and the score, at the very top
  const oppY = portrait ? topPad + (ch * oppS) / 2 + 4 : 10 + (ch * oppS) / 2;
  const handY = H - ch / 2 - ch * 0.1 - (portrait ? 18 : 8);
  const midY = portrait ? oppY + (ch * oppS) / 2 + (handY - ch / 2 - (oppY + (ch * oppS) / 2)) * 0.42 : (oppY + (ch * oppS) / 2 + handY - ch / 2) / 2 - ch * 0.02;
  const gap = cw * (portrait ? 0.7 : 0.78);
  // a showdown: the two spreads go to the top and bottom edges, leaving the middle for the result
  const showS = portrait ? 0.78 : H < 520 ? 0.62 : 0.8;
  const sh = ch * showS;
  const rows: [number, number] = [topPad + sh / 2 + (portrait ? 22 : 12), H - sh / 2 - 30];
  return { W, H, cw, ch, portrait, stock: { x: W / 2 - gap, y: midY }, pile: { x: W / 2 + gap, y: midY }, handY, oppY, oppS, topPad, rows, showS };
}

/** your hand: a gentle fan; `groups` gives each card's meld group (-1 = loose) — groups are spaced apart */
export function handLayout(g: Geo, order: Card[], groups: Map<Card, number> | null, sel: Card | null, out: Map<Card, Pos>) {
  const n = order.length;
  if (!n) return;
  const gaps: number[] = [];
  let gapCount = 0;
  for (let i = 0; i < n; i++) {
    const brk = i > 0 && groups && groups.get(order[i]) !== groups.get(order[i - 1]);
    if (brk) gapCount++;
    gaps.push(gapCount);
  }
  const avail = g.W - (g.portrait ? 40 : 28);
  const gapW = g.cw * (g.portrait ? 0.12 : 0.2);
  const maxStep = g.cw * (g.portrait ? 0.56 : 0.64);
  const step = Math.max(g.cw * 0.26, Math.min(maxStep, (avail - g.cw - gapCount * gapW) / Math.max(1, n - 1)));
  const width = g.cw + step * (n - 1) + gapCount * gapW;
  const x0 = g.W / 2 - width / 2 + g.cw / 2;
  const mid = (n - 1) / 2;
  for (let i = 0; i < n; i++) {
    const c = order[i];
    const t = (i - mid) / Math.max(1, n);
    const lift = c === sel ? g.ch * 0.2 : 0;
    out.set(c, { x: x0 + i * step + gaps[i] * gapW, y: g.handY + t * t * g.ch * 0.35 - lift, r: t * (g.portrait ? 7 : 9), s: 1, face: true, z: 200 + i });
  }
}

/** the opponent's hand: a tight face-down fan at the top */
export function oppLayout(g: Geo, cards: Card[], out: Map<Card, Pos>) {
  const n = cards.length;
  const s = g.oppS, w = g.cw * s;
  const step = Math.min(w * 0.42, (g.W * 0.7 - w) / Math.max(1, n - 1));
  const x0 = g.W / 2 - (step * (n - 1)) / 2;
  const mid = (n - 1) / 2;
  for (let i = 0; i < n; i++) {
    const t = (i - mid) / Math.max(1, n);
    out.set(cards[i], { x: x0 + i * step, y: g.oppY - t * t * g.ch * s * 0.3, r: -t * 10, s, face: false, z: 60 + i });
  }
}

/** a little untidiness for the pile, fixed per card */
const tilt = (c: Card) => (((c * 37) % 11) - 5) * 1.1;
const nudge = (c: Card) => (((c * 53) % 7) - 3) * 0.8;

export function stockLayout(g: Geo, deck: Card[], out: Map<Card, Pos>, aside = false) {
  const n = deck.length;
  for (let i = 0; i < n; i++) {
    const k = Math.min(i, 14) * 0.22;
    out.set(deck[i], aside ? { x: g.cw * 0.45 + k * 0.5, y: g.H * 0.5 - k, r: 0, s: 0.6, face: false, z: 1 + i } : { x: g.stock.x - k * 0.6, y: g.stock.y - k, r: 0, s: 1, face: false, z: 1 + i });
  }
}

export function pileLayout(g: Geo, pile: Card[], out: Map<Card, Pos>, downTop: Card | null, aside = false) {
  const n = pile.length;
  for (let i = 0; i < n; i++) {
    const c = pile[i];
    const deep = n - 1 - i;
    const show = deep < 3;
    out.set(c, aside
      ? { x: g.W - g.cw * 0.45, y: g.H * 0.5, r: tilt(c), s: 0.6, face: c !== downTop, z: 100 + i }
      : { x: g.pile.x + (show ? nudge(c) : 0), y: g.pile.y + (show ? nudge(c + 3) : 0), r: c === downTop ? 90 : tilt(c), s: 1, face: c !== downTop, z: 100 + i });
  }
}

/** a showdown spread: meld groups then loose cards, centred on row y */
export function spreadLayout(g: Geo, groups: Card[][], y: number, out: Map<Card, Pos>, z0: number) {
  const s = g.showS, w = g.cw * s;
  const total = groups.reduce((a, b) => a + b.length, 0);
  const ng = groups.filter((x) => x.length).length;
  const gapW = w * 0.28;
  let step = Math.min(w * 0.5, (g.W - (g.portrait ? 44 : 28) - w - (ng - 1) * gapW) / Math.max(1, total - 1));
  step = Math.max(w * 0.22, step);
  const width = w + step * (total - 1) + (ng - 1) * gapW;
  let x = g.W / 2 - width / 2 + w / 2;
  let k = 0;
  for (const grp of groups) {
    if (!grp.length) continue;
    for (const c of grp) { out.set(c, { x, y, r: 0, s, face: true, z: z0 + k }); x += step; k++; }
    x += gapW;
  }
}

/** order a meld's cards for display (runs low to high) */
export const meldCards = (m: Meld) => m.kind === "run" ? [...m.cards].sort((a, b) => a - b) : m.cards;
