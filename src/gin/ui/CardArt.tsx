"use client";
// Gin Rummy Lounge card art, all drawn here in SVG (no image files): ivory faces with classic corner indices and pip
// layouts, original court cards (a gold crown, tiara or plumed cap over a framed suit emblem, mirrored like a
// double-ended card) and eight card backs. Suits are paths, never text glyphs, so they can't turn into emoji.
import { memo } from "react";
import { RANK_LABEL, isRed, rankOf, suitOf, type Card } from "../cards";

const RED = "#b3122b", BLACK = "#16161a", GOLD = "#c9a14a";
export const SUIT_PATH = [
  // spade
  "M50 3C50 3 6 36 6 60c0 14 11 22 23 22 9 0 15-4 18-10-1 11-6 19-14 25h34c-8-6-13-14-14-25 3 6 9 10 18 10 12 0 23-8 23-22C94 36 50 3 50 3Z",
  // heart
  "M50 92C22 70 4 52 4 31 4 15 16 5 30 5c9 0 16 5 20 13 4-8 11-13 20-13 14 0 26 10 26 26 0 21-18 39-46 61Z",
  // club
  "M50 4a20 20 0 0 1 17 30 20 20 0 1 1-12 34c1 11 6 19 14 25H31c8-6 13-14 14-25a20 20 0 1 1-12-34A20 20 0 0 1 50 4Z",
  // diamond
  "M50 2C62 20 76 36 92 50 76 64 62 80 50 98 38 80 24 64 8 50 24 36 38 20 50 2Z",
];

/** a suit mark centred at (x, y), `s` wide; flip = upside down (the lower half of a card) */
export function Pip({ suit, x, y, s, flip = false, fill }: { suit: number; x: number; y: number; s: number; flip?: boolean; fill?: string }) {
  const k = s / 100;
  return <path d={SUIT_PATH[suit]} fill={fill ?? (suit & 1 ? RED : BLACK)} transform={`translate(${x - s / 2} ${y - s / 2}) ${flip ? `rotate(180 ${s / 2} ${s / 2}) ` : ""}scale(${k})`} />;
}

const C1 = 31, C2 = 50, C3 = 69;
const LAYOUT: Record<number, [number, number][]> = {
  2: [[C2, 27], [C2, 113]],
  3: [[C2, 27], [C2, 70], [C2, 113]],
  4: [[C1, 27], [C3, 27], [C1, 113], [C3, 113]],
  5: [[C1, 27], [C3, 27], [C2, 70], [C1, 113], [C3, 113]],
  6: [[C1, 27], [C3, 27], [C1, 70], [C3, 70], [C1, 113], [C3, 113]],
  7: [[C1, 27], [C3, 27], [C2, 48.5], [C1, 70], [C3, 70], [C1, 113], [C3, 113]],
  8: [[C1, 27], [C3, 27], [C2, 48.5], [C1, 70], [C3, 70], [C2, 91.5], [C1, 113], [C3, 113]],
  9: [[C1, 27], [C3, 27], [C1, 55.7], [C3, 55.7], [C2, 70], [C1, 84.3], [C3, 84.3], [C1, 113], [C3, 113]],
  10: [[C1, 27], [C3, 27], [C2, 41.3], [C1, 55.7], [C3, 55.7], [C1, 84.3], [C3, 84.3], [C2, 98.7], [C1, 113], [C3, 113]],
};

function Crown({ kind, color }: { kind: number; color: string }) {
  // drawn in a 40 × 26 box
  if (kind === 13) return (
    <g>
      <path d="M3 24 5 7l9 9 6-13 6 13 9-9 2 17Z" fill={GOLD} stroke="#7a5a1c" strokeWidth="1.2" strokeLinejoin="round" />
      <rect x="3" y="21" width="34" height="4" rx="1" fill="#e5c46d" stroke="#7a5a1c" strokeWidth="1" />
      {[5, 20, 35].map((x, i) => <circle key={i} cx={x} cy={i === 1 ? 3 : 7} r="2.2" fill={color} stroke="#7a5a1c" strokeWidth=".8" />)}
    </g>
  );
  if (kind === 12) return (
    <g>
      <path d="M3 24Q20-4 37 24Z" fill={GOLD} stroke="#7a5a1c" strokeWidth="1.2" />
      <path d="M8 24Q20 6 32 24" fill="none" stroke="#fff4cf" strokeWidth="1.2" />
      <circle cx="20" cy="9" r="3.4" fill={color} stroke="#7a5a1c" strokeWidth=".8" />
      <circle cx="11" cy="16" r="1.8" fill="#fff4cf" /><circle cx="29" cy="16" r="1.8" fill="#fff4cf" />
    </g>
  );
  return (
    <g>
      <path d="M4 24Q6 10 20 9q14 1 16 15Z" fill={color} stroke="#3a2a12" strokeWidth="1.1" />
      <rect x="3" y="21" width="34" height="4" rx="2" fill={GOLD} stroke="#7a5a1c" strokeWidth=".9" />
      <path d="M27 11q9-12 13-9-4 2-6 6-2 3-7 5Z" fill="#e5c46d" stroke="#7a5a1c" strokeWidth=".9" />
    </g>
  );
}

function Court({ c }: { c: Card }) {
  const r = rankOf(c), s = suitOf(c), col = isRed(c) ? RED : BLACK, tint = isRed(c) ? "#fcf0ee" : "#eef0f4";
  const leaf = "M0 0q-7-9-2-22M-2-6l-4-1M-3-12l-4-2M-2-17l-3-3";
  return (
    <g>
      <rect x="17" y="12" width="66" height="116" rx="5" fill={tint} stroke={col} strokeWidth="1.5" />
      <rect x="20.5" y="15.5" width="59" height="109" rx="3" fill="none" stroke={GOLD} strokeWidth="1" />
      {[[24, 19], [76, 19], [24, 121], [76, 121]].map(([x, y], i) => <path key={i} d={`M${x} ${y - 2.2}l2.2 2.2-2.2 2.2-2.2-2.2Z`} fill={GOLD} />)}
      <g transform="translate(30 23)"><Crown kind={r} color={col} /></g>
      <text x="50" y="93" textAnchor="middle" fontSize="42" fontWeight="700" fill={col} fontFamily="'Times New Roman','Noto Serif','Liberation Serif',serif">{RANK_LABEL[r]}</text>
      <g transform="translate(31 95)" fill="none" stroke={GOLD} strokeWidth="1.3" strokeLinecap="round"><path d={leaf} /></g>
      <g transform="translate(69 95) scale(-1 1)" fill="none" stroke={GOLD} strokeWidth="1.3" strokeLinecap="round"><path d={leaf} /></g>
      <Pip suit={s} x={50} y={109} s={15} />
    </g>
  );
}

function FaceSvg({ c }: { c: Card }) {
  const r = rankOf(c), s = suitOf(c), col = isRed(c) ? RED : BLACK;
  const idx = (
    <g>
      <text x="9.5" y="21" textAnchor="middle" fontSize={r === 10 ? 15.5 : 18} fontWeight="700" fill={col} fontFamily="'Times New Roman','Noto Serif','Liberation Serif',serif" letterSpacing={r === 10 ? -1.2 : 0}>{RANK_LABEL[r]}</text>
      <Pip suit={s} x={9.5} y={31} s={11} />
    </g>
  );
  return (
    <svg viewBox="0 0 100 140" className="gin-svg" aria-hidden>
      <rect x=".75" y=".75" width="98.5" height="138.5" rx="7.5" fill="url(#gin-ivory)" stroke="#cfc6b4" strokeWidth="1.5" />
      {r === 1 ? (
        <g>
          {s === 0 && <circle cx="50" cy="70" r="27" fill="none" stroke={GOLD} strokeWidth="1.4" />}
          <Pip suit={s} x={50} y={70} s={s === 0 ? 40 : 34} />
        </g>
      ) : r > 10 ? <Court c={c} /> : (
        LAYOUT[r].map(([x, y], i) => <Pip key={i} suit={s} x={x} y={y} s={r >= 9 ? 17 : 19} flip={y > 70} />)
      )}
      {idx}
      <g transform="rotate(180 50 70)">{idx}</g>
    </svg>
  );
}
export const CardFace = memo(FaceSvg);

export const BACKS: { id: string; name: string; price: number; a: string; b: string; kind: string }[] = [
  { id: "navy", name: "Classic Navy", price: 0, a: "#1d2f5c", b: "#c9a14a", kind: "lattice" },
  { id: "emerald", name: "Emerald Lattice", price: 200, a: "#0e5a3c", b: "#e5d29a", kind: "lattice" },
  { id: "burgundy", name: "Burgundy Rings", price: 400, a: "#6d1426", b: "#f0c9a0", kind: "rings" },
  { id: "deco", name: "Gold Deco", price: 650, a: "#141414", b: "#d6b05c", kind: "fans" },
  { id: "stars", name: "Midnight Stars", price: 900, a: "#151a3a", b: "#f3d98b", kind: "stars" },
  { id: "ivory", name: "Ivory Lines", price: 1300, a: "#efe6d2", b: "#8a6b2e", kind: "lines" },
  { id: "teal", name: "Teal Waves", price: 1800, a: "#0d4d55", b: "#9ee0d8", kind: "waves" },
  { id: "royal", name: "Royal Purple", price: 2500, a: "#3b1650", b: "#e8c66a", kind: "rings" },
];

/** shared <defs>: the ivory face gradient and every back pattern (rendered once by the table) */
export function CardDefs() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden>
      <defs>
        <linearGradient id="gin-ivory" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fffefa" /><stop offset="1" stopColor="#f6f0e2" />
        </linearGradient>
        {BACKS.map((b) => (
          <pattern key={b.id} id={`gin-pat-${b.id}`} width="12" height="12" patternUnits="userSpaceOnUse">
            <rect width="12" height="12" fill={b.a} />
            {b.kind === "lattice" && <path d="M0 6 6 0 12 6 6 12Z" fill="none" stroke={b.b} strokeWidth=".7" opacity=".7" />}
            {b.kind === "rings" && <><circle cx="6" cy="6" r="4" fill="none" stroke={b.b} strokeWidth=".7" opacity=".7" /><circle cx="0" cy="0" r="2" fill={b.b} opacity=".35" /><circle cx="12" cy="12" r="2" fill={b.b} opacity=".35" /></>}
            {b.kind === "fans" && <><path d="M0 12A6 6 0 0 1 12 12" fill="none" stroke={b.b} strokeWidth=".8" opacity=".8" /><path d="M3 12A3 3 0 0 1 9 12" fill="none" stroke={b.b} strokeWidth=".6" opacity=".6" /></>}
            {b.kind === "stars" && <><path d="M6 2l1 3h3l-2.5 2 1 3L6 8.2 3.5 10l1-3L2 5h3Z" fill={b.b} opacity=".55" /></>}
            {b.kind === "lines" && <path d="M0 3H12M0 9H12" stroke={b.b} strokeWidth=".5" opacity=".6" />}
            {b.kind === "waves" && <path d="M0 6q3-4 6 0t6 0" fill="none" stroke={b.b} strokeWidth=".8" opacity=".7" />}
          </pattern>
        ))}
      </defs>
    </svg>
  );
}

function BackSvg({ back }: { back: string }) {
  const b = BACKS.find((x) => x.id === back) ?? BACKS[0];
  return (
    <svg viewBox="0 0 100 140" className="gin-svg" aria-hidden>
      <rect x=".75" y=".75" width="98.5" height="138.5" rx="7.5" fill="#fbf7ee" stroke="#cfc6b4" strokeWidth="1.5" />
      <rect x="6" y="6" width="88" height="128" rx="4.5" fill={`url(#gin-pat-${b.id})`} stroke={b.b} strokeWidth="1.4" />
      <rect x="10" y="10" width="80" height="120" rx="3" fill="none" stroke={b.b} strokeWidth=".7" opacity=".7" />
      <g transform="translate(50 70)">
        <ellipse rx="17" ry="22" fill={b.a} stroke={b.b} strokeWidth="1.3" />
        <text y="5.5" textAnchor="middle" fontSize="16" fontWeight="700" fill={b.b} fontFamily="'Times New Roman','Noto Serif',serif" fontStyle="italic">G</text>
      </g>
    </svg>
  );
}
export const CardBack = memo(BackSvg);

/** a small card for menus and sheets */
export function MiniCard({ c, back, w = 44 }: { c: Card | null; back?: string; w?: number }) {
  return <span className="gin-mini" style={{ width: w, height: w * 1.4 }}>{c === null ? <CardBack back={back ?? "navy"} /> : <CardFace c={c} />}</span>;
}
