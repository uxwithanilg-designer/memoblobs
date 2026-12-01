// Where everything sits at the poker table, for any screen and two to six players: the oval felt, each player's spot
// around it (you at the bottom), their cards, the chips they've bet (between them and the middle), the five board
// cards, the pot and the dealer's deck. Positions are in px.
export interface P2 { x: number; y: number }
export interface SeatGeo extends P2 { side: "b" | "l" | "r" | "t"; hole: P2; holeS: number; bet: P2; button: P2 }
export interface Geo {
  W: number; H: number; portrait: boolean; cw: number; ch: number;
  felt: { cx: number; cy: number; rx: number; ry: number };
  seats: SeatGeo[];
  board: P2[]; boardS: number; pot: P2; deck: P2; muck: P2;
  /** your own two cards (bigger) */
  mine: P2; mineS: number;
  /** the space kept free at the bottom for the action buttons */
  barH: number;
}

/** the spots around the table (angles: 90 = bottom, 180 = left, 270 = top), picked for each table size */
/** on a tall phone the side spots keep clear of the board in the middle */
const SLOTS_TALL: Record<number, number[]> = {
  2: [90, 270],
  3: [90, 220, 320],
  4: [90, 215, 270, 325],
  5: [90, 150, 220, 320, 30],
  6: [90, 145, 215, 270, 325, 35],
};
const SLOTS: Record<number, number[]> = {
  2: [90, 270],
  3: [90, 215, 325],
  4: [90, 180, 270, 0],
  5: [90, 155, 225, 315, 25],
  6: [90, 150, 210, 270, 330, 30],
};

export function geometry(W: number, H: number, n: number): Geo {
  const portrait = H > W * 1.02;
  const barH = portrait ? 132 : 0;
  const cw = portrait ? Math.max(36, Math.min(W / 7.4, (H - barH) / 9.6, 66)) : Math.max(40, Math.min(H / 7.6, W / 15, 84));
  const ch = cw * 1.4;
  const top = portrait ? 66 : 50;
  const bottom = H - barH - (portrait ? ch * 1.25 + 34 : ch * 1.18 + 44);
  const felt = portrait
    ? { cx: W / 2, cy: (top + bottom) / 2 + 4, rx: W * 0.39, ry: (bottom - top) / 2 - 6 }
    : { cx: W / 2, cy: (top + bottom) / 2 + 6, rx: Math.min(W * 0.36, (bottom - top) * 1.15), ry: (bottom - top) / 2 - 4 };
  const slots = (portrait ? SLOTS_TALL : SLOTS)[Math.max(2, Math.min(6, n))];
  const seats: SeatGeo[] = slots.map((deg, i) => {
    const a = (deg * Math.PI) / 180;
    const cos = Math.cos(a), sin = Math.sin(a);
    const side: SeatGeo["side"] = i === 0 ? "b" : Math.abs(sin) > 0.9 ? "t" : cos < 0 ? "l" : "r";
    let x = felt.cx + cos * felt.rx * (portrait ? 0.96 : 1.04);
    let y = felt.cy + sin * felt.ry * (portrait ? 1.0 : 1.08);
    if (i === 0) { x = felt.cx; y = H - barH - (portrait ? 30 : 34); }
    // the other players' cards sit just inside the table from their spot; yours are bigger, above your spot
    const holeS = portrait ? 0.5 : 0.56;
    // the top spot's cards go beside it (below it would cover the pot)
    const hole = i === 0 ? { x: felt.cx, y: y - ch * 0.75 - 10 } : side === "t" ? { x: x + (portrait ? 62 : 78) + cw * holeS * 0.55, y: y + 2 } : { x: x - cos * cw * 0.15, y: y - (ch * holeS * 0.62 + 14) };
    const k = i === 0 ? 0.5 : 0.42;
    const bet = i === 0 ? { x: felt.cx + cw * 1.4, y: felt.cy + felt.ry * 0.62 } : { x: x + (felt.cx - x) * k, y: y + (felt.cy - y) * k + (side === "t" ? ch * 0.25 : 0) };
    const button = i === 0 ? { x: felt.cx - cw * 1.5, y: felt.cy + felt.ry * 0.66 } : { x: x + (felt.cx - x) * 0.27 + (cos >= 0 ? -1 : 1) * cw * 0.55, y: y + (felt.cy - y) * 0.27 };
    return { x, y, side, hole, holeS, bet, button };
  });
  const boardS = portrait ? 1 : 1;
  const gap = cw * 1.08;
  const board = Array.from({ length: 5 }, (_, i) => ({ x: felt.cx + (i - 2) * gap, y: felt.cy + (portrait ? 4 : 2) }));
  const pot = { x: felt.cx, y: felt.cy - ch * 0.5 - (portrait ? 26 : 30) };
  const deck = { x: felt.cx + gap * 2.9, y: felt.cy - ch * 0.15 };
  return { W, H, portrait, cw, ch, felt, seats, board, boardS, pot, deck: portrait ? { x: felt.cx, y: felt.cy - ch * 1.25 } : deck, muck: { x: felt.cx - gap * 2.9, y: felt.cy }, mine: seats[0].hole, mineS: portrait ? 1.25 : 1.3, barH };
}
