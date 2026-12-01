// Where every card sits at the Spades table, for any screen: your hand along the bottom (two rows on a narrow phone),
// your partner's face-down fan at the top, the two opponents' fans down the left and right edges, and the trick in the
// middle — each card in front of the player who played it. Won tricks slide to the winner and fade. Positions are
// card centres in px; the table turns them into transforms and CSS transitions do the moving.
import type { Card, Seat } from "../cards";

export interface Anchor { x: number; y: number }
export interface Geo {
  /** the trick area's size (for the inlay ring) */
  ringW: number; ringH: number;
  W: number; H: number; cw: number; ch: number; portrait: boolean; rows2: boolean;
  /** the hand: the front row's centre line (and the back row's, on a phone) */
  handY: number; backY: number; handTop: number;
  /** the trick: its centre, each seat's spot and the trick cards' scale */
  cx: number; cy: number; ts: number; spot: Anchor[];
  /** the face-down hands of the others: scale and centre (West and East are vertical) */
  sS: number; fan: Anchor[];
  /** each player's name badge */
  badge: (Anchor & { align: "l" | "r" | "c" })[];
  topPad: number;
  /** the side fans' card step */
  sideStep: number;
  /** where the status line and the tool buttons sit */
  statusY: number; toolsY: number;
}
export interface Pos { x: number; y: number; r: number; s: number; face: boolean; z: number; gone?: boolean }

export function geometry(W: number, H: number): Geo {
  const portrait = H > W * 1.02;
  const topPad = portrait ? 108 : 8;
  let cw: number, rows2 = false;
  if (portrait) {
    cw = Math.min(W / 4.9, H / 7.4, 96);
    rows2 = (W - 16 - cw) / 12 < cw * 0.42; // 13 cards in one row would be too tight to read
    if (!rows2) cw = Math.min(cw, (W - 16) / 6.4);
  } else cw = Math.min(118, H / 5.1, W / 12.5);
  cw = Math.max(40, cw);
  const ch = cw * 1.4;
  const sS = portrait ? 0.44 : 0.5;
  const handY = H - ch / 2 - ch * 0.07 - (portrait ? 8 : 4);
  const backY = rows2 ? handY - ch * 0.46 : handY;
  const handTop = backY - ch / 2;
  // the others' fans
  const fw = cw * sS, fh = ch * sS;
  const nY = topPad + fh / 2 + (portrait ? 4 : 2);
  // the trick
  const cx = W / 2;
  const top = nY + fh / 2 + (portrait ? 34 : 8), bottom = handTop - (portrait ? 112 : 12);
  const cy = (top + bottom) / 2;
  const ts = Math.max(0.55, Math.min(portrait ? 0.9 : 0.86, (bottom - top) / (ch * 2.15), (W - 2 * (12 + fh + 6)) / (cw * 3.3)));
  const dx = cw * ts * 1.08, dy = ch * ts * 0.56;
  const spot: Anchor[] = [{ x: cx, y: cy + dy }, { x: cx - dx, y: cy }, { x: cx, y: cy - dy }, { x: cx + dx, y: cy }];
  // the side fans: as long as there's room for, and clear of the score board in the top left corner
  const short = !portrait && H < 520;
  const sideRoom = Math.max(fw * 2, Math.min(H * (short ? 0.3 : portrait ? 0.24 : 0.5), handTop - 150));
  const sideStep = Math.max(fw * 0.08, Math.min(fw * 0.2, (sideRoom - fw) / 12));
  const fanLen = fw + 12 * sideStep;
  const boardBottom = short ? 104 : 136;
  const sideY = portrait ? cy + 10 : Math.max((nY + handTop) / 2 - ch * 0.05, boardBottom + fanLen / 2 + 6);
  const sideX = 12 + fh / 2;
  const fan: Anchor[] = [{ x: W / 2, y: handY }, { x: sideX, y: sideY }, { x: W / 2, y: nY }, { x: W - sideX, y: sideY }];
  // badges: partner beside the top fan, West / East under their fans (above them on a phone, inside them on a short
  // landscape screen), you at the bottom left
  const inner = !portrait && sideY + fanLen / 2 + 34 > handTop - 120;
  const sideBadgeY = portrait ? sideY - fanLen / 2 - 26 : inner ? sideY : Math.min(sideY + fanLen / 2 + 34, handTop - 110);
  const badge: Geo["badge"] = [
    { x: 10, y: portrait ? handTop - 50 : handTop - 8, align: "l" },
    { x: inner ? 12 + fh + 8 : 8, y: sideBadgeY, align: "l" },
    { x: W / 2 + Math.min(fanLen, W * 0.4) / 2 + 12, y: Math.max(26, nY - 20), align: "l" },
    { x: inner ? W - 12 - fh - 8 : W - 8, y: sideBadgeY, align: "r" },
  ];
  if (portrait) badge[2] = { x: W / 2 + fanLen / 2 + 8, y: nY - 20, align: "l" };
  const statusY = portrait ? handTop - 28 : handTop - 34, toolsY = portrait ? handTop - 96 : handTop - 56;
  return { W, H, cw, ch, portrait, rows2, handY, backY, handTop, cx, cy, ts, spot, sS, fan, badge, topPad, ringW: 2 * dx + cw * ts * 1.5, ringH: 2 * dy + ch * ts * 1.15, sideStep, statusY, toolsY };
}

/** your hand, sorted; `sel` lifts the chosen cards; `lift` marks the cards you may play (when it's your turn) */
export function handLayout(g: Geo, order: Card[], sel: readonly Card[], out: Map<Card, Pos>, faceUp: boolean) {
  const n = order.length;
  if (!n) return;
  const rows: Card[][] = g.rows2 && n > 7 ? [order.slice(0, Math.ceil(n / 2)), order.slice(Math.ceil(n / 2))] : [order];
  rows.forEach((row, ri) => {
    const m = row.length;
    const y = rows.length === 2 ? (ri === 0 ? g.backY : g.handY) : g.handY;
    const avail = g.W - (g.portrait ? 16 : 40);
    const maxStep = g.cw * (g.rows2 ? 0.7 : 0.6);
    const step = Math.max(g.cw * 0.3, Math.min(maxStep, (avail - g.cw) / Math.max(1, m - 1)));
    const width = g.cw + step * (m - 1);
    const x0 = g.W / 2 - width / 2 + g.cw / 2;
    const mid = (m - 1) / 2;
    row.forEach((c, i) => {
      const t = (i - mid) / Math.max(1, m);
      const lift = sel.includes(c) ? g.ch * 0.2 : 0;
      const curve = rows.length === 2 ? 0.12 : 0.3;
      out.set(c, { x: x0 + i * step, y: y + t * t * g.ch * curve - lift, r: t * (rows.length === 2 ? 4 : 8), s: 1, face: faceUp, z: 200 + ri * 20 + i });
    });
  });
}

/** another player's face-down hand: a tight fan (vertical for West and East) */
export function fanLayout(g: Geo, seat: Seat, cards: Card[], out: Map<Card, Pos>) {
  const n = cards.length;
  if (!n) return;
  const s = g.sS, w = g.cw * s;
  const a = g.fan[seat];
  const vertical = seat === 1 || seat === 3;
  const step = vertical ? g.sideStep : Math.max(w * 0.08, Math.min(w * 0.2, (g.W * 0.4 - w) / Math.max(1, n - 1)));
  const mid = (n - 1) / 2;
  for (let i = 0; i < n; i++) {
    const t = (i - mid) / Math.max(1, n);
    const off = (i - mid) * step;
    if (vertical) out.set(cards[i], { x: a.x + (seat === 1 ? 1 : -1) * t * t * w * 0.5, y: a.y + off, r: (seat === 1 ? 90 : -90) - t * 6 * (seat === 1 ? 1 : -1), s, face: false, z: 60 + i });
    else out.set(cards[i], { x: a.x + off, y: a.y + t * t * g.ch * s * 0.25, r: 180 - t * 10, s, face: false, z: 60 + i });
  }
}

/** a little untidiness for the trick, fixed per card */
const tilt = (c: Card) => (((c * 37) % 11) - 5) * 1.2;
/** a card on the trick spot of the seat that played it */
export function trickPos(g: Geo, seat: Seat, c: Card, k: number): Pos {
  const p = g.spot[seat];
  return { x: p.x + ((c * 13) % 5) - 2, y: p.y + ((c * 7) % 5) - 2, r: tilt(c), s: g.ts, face: true, z: 400 + k };
}
/** a finished trick sweeps over to its winner and fades */
export function wonPos(g: Geo, seat: Seat, c: Card, k: number): Pos {
  const b = seat === 0 ? { x: g.W / 2, y: g.H + g.ch * 0.2 } : seat === 2 ? { x: g.W / 2, y: -g.ch * 0.2 } : g.fan[seat];
  return { x: b.x + (k % 4) * 2, y: b.y, r: tilt(c) * 2, s: g.ts * 0.5, face: false, z: 120 + k, gone: true };
}
/** the deck in the middle before the deal */
export function deckPos(g: Geo, i: number): Pos {
  const k = Math.min(i, 26) * 0.18;
  return { x: g.cx - k * 0.4, y: g.cy - k, r: 0, s: g.ts, face: false, z: 1 + i };
}
