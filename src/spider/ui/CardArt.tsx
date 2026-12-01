"use client";
// Silkweb Spider Solitaire card art, drawn here in SVG (no image files). Built for Spider's deep stacks: the rank and
// suit sit large across the top strip, the only part you see of a stacked card, so they read even on a small phone.
// Pips sit below the strip; court cards are silver-framed panels with a big letter and a crown, diadem or quill; the
// backs are an original silk-web pattern. Suits are paths, never text glyphs, so they can't turn into emoji.
import { memo } from "react";
import { RANK_LABEL, isRed, rankOf, suitOf, type Card } from "../rules";

const RED = "#c8102e", BLACK = "#121826", SILVER = "#8d9bb0";
const FONT = "'Helvetica Neue',Arial,'Roboto','Liberation Sans',sans-serif";
export const SUIT_PATH = [
  "M50 3C50 3 6 36 6 60c0 14 11 22 23 22 9 0 15-4 18-10-1 11-6 19-14 25h34c-8-6-13-14-14-25 3 6 9 10 18 10 12 0 23-8 23-22C94 36 50 3 50 3Z",
  "M50 92C22 70 4 52 4 31 4 15 16 5 30 5c9 0 16 5 20 13 4-8 11-13 20-13 14 0 26 10 26 26 0 21-18 39-46 61Z",
  "M50 4a20 20 0 0 1 17 30 20 20 0 1 1-12 34c1 11 6 19 14 25H31c8-6 13-14 14-25a20 20 0 1 1-12-34A20 20 0 0 1 50 4Z",
  "M50 2C62 20 76 36 92 50 76 64 62 80 50 98 38 80 24 64 8 50 24 36 38 20 50 2Z",
];
export function Pip({ suit, x, y, s, flip = false, fill }: { suit: number; x: number; y: number; s: number; flip?: boolean; fill?: string }) {
  return <path d={SUIT_PATH[suit]} fill={fill ?? (suit & 1 ? RED : BLACK)} transform={`translate(${x - s / 2} ${y - s / 2}) ${flip ? `rotate(180 ${s / 2} ${s / 2}) ` : ""}scale(${s / 100})`} />;
}

// pip layouts in the area below the index strip (y 40…128)
const C1 = 30, C2 = 50, C3 = 70, T = 44, B = 124, M = 84;
const q = (k: number) => T + ((B - T) * k) / 3;
const LAYOUT: Record<number, [number, number][]> = {
  2: [[C2, T], [C2, B]],
  3: [[C2, T], [C2, M], [C2, B]],
  4: [[C1, T], [C3, T], [C1, B], [C3, B]],
  5: [[C1, T], [C3, T], [C2, M], [C1, B], [C3, B]],
  6: [[C1, T], [C3, T], [C1, M], [C3, M], [C1, B], [C3, B]],
  7: [[C1, T], [C3, T], [C2, (T + M) / 2], [C1, M], [C3, M], [C1, B], [C3, B]],
  8: [[C1, T], [C3, T], [C2, (T + M) / 2], [C1, M], [C3, M], [C2, (M + B) / 2], [C1, B], [C3, B]],
  9: [[C1, q(0)], [C3, q(0)], [C1, q(1)], [C3, q(1)], [C2, M], [C1, q(2)], [C3, q(2)], [C1, q(3)], [C3, q(3)]],
  10: [[C1, q(0)], [C3, q(0)], [C2, (q(0) + q(1)) / 2], [C1, q(1)], [C3, q(1)], [C1, q(2)], [C3, q(2)], [C2, (q(2) + q(3)) / 2], [C1, q(3)], [C3, q(3)]],
};

function Emblem({ r, col }: { r: number; col: string }) {
  // drawn in a 36 × 22 box, outlined in silver with the suit colour
  if (r === 13) return <path d="M3 20 5 5l8 8 5-11 5 11 8-8 2 15Z" fill="none" stroke={col} strokeWidth="2" strokeLinejoin="round" />;
  if (r === 12) return <g fill="none" stroke={col} strokeWidth="2"><path d="M3 20Q18-2 33 20" /><circle cx="18" cy="8" r="3" fill={col} /></g>;
  return <path d="M6 20C14 14 22 6 32 2c-3 6-8 13-16 17M12 18l3-4M17 15l3-4" fill="none" stroke={col} strokeWidth="2" strokeLinecap="round" />;
}

function Court({ c }: { c: Card }) {
  const r = rankOf(c), s = suitOf(c), col = isRed(c) ? RED : BLACK;
  return (
    <g>
      <rect x="14" y="36" width="72" height="96" rx="5" fill={isRed(c) ? "#fcf0f2" : "#eef2f8"} stroke={SILVER} strokeWidth="1.4" />
      <path d="M14 60 L50 40 L86 60 M14 108 L50 128 L86 108" fill="none" stroke={SILVER} strokeWidth=".8" opacity=".7" />
      <g transform="translate(32 44)"><Emblem r={r} col={col} /></g>
      <text x="50" y="104" textAnchor="middle" fontSize="40" fontWeight="800" fill={col} fontFamily={FONT}>{RANK_LABEL[r]}</text>
      <Pip suit={s} x={50} y={118} s={13} />
    </g>
  );
}

function FaceSvg({ c }: { c: Card }) {
  const r = rankOf(c), s = suitOf(c), col = isRed(c) ? RED : BLACK;
  return (
    <svg viewBox="0 0 100 140" className="spi-svg" aria-hidden>
      <rect x=".75" y=".75" width="98.5" height="138.5" rx="8" fill="url(#spi-face)" stroke="#c3cad6" strokeWidth="1.5" />
      {/* the index strip: what shows of a stacked card */}
      <text x="7" y="29" fontSize={r === 10 ? 27 : 30} fontWeight="800" fill={col} fontFamily={FONT} letterSpacing={r === 10 ? -2 : 0}>{RANK_LABEL[r]}</text>
      <Pip suit={s} x={81} y={17} s={22} />
      {r === 1 ? <Pip suit={s} x={50} y={86} s={s === 0 ? 46 : 40} />
        : r > 10 ? <Court c={c} />
        : LAYOUT[r].map(([x, y], i) => <Pip key={i} suit={s} x={x} y={y} s={r >= 9 ? 15 : 17} flip={y > M + 1} />)}
    </svg>
  );
}
export const CardFace = memo(FaceSvg);

export const BACKS: { id: string; name: string; price: number; base: string; line: string }[] = [
  { id: "web", name: "Silver Web", price: 0, base: "#15294a", line: "#c9d6ea" },
  { id: "dawn", name: "Dawn Teal", price: 250, base: "#0f4a4f", line: "#bfeee6" },
  { id: "rose", name: "Rose Silk", price: 500, base: "#5a1830", line: "#f3c6d3" },
  { id: "ink", name: "Ink and Silver", price: 800, base: "#101216", line: "#d7dde6" },
  { id: "lilac", name: "Lilac Dusk", price: 1200, base: "#3b2a63", line: "#e2d6ff" },
  { id: "pearl", name: "Pearl and Gold", price: 2000, base: "#f2ede2", line: "#b08a3c" },
];

/** shared <defs>: the face gradient (rendered once by the table) */
export function CardDefs() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden>
      <defs>
        <linearGradient id="spi-face" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#f1f4f9" /></linearGradient>
      </defs>
    </svg>
  );
}

const WEB = (() => {
  // a silk web: spokes from the centre and rings of threads between them
  const cx = 50, cy = 70, spokes = 12, rings = [9, 17, 26, 36, 47, 59];
  const pts = (rad: number, k: number) => { const a = (k / spokes) * Math.PI * 2 - Math.PI / 2; return [cx + Math.cos(a) * rad * 0.8, cy + Math.sin(a) * rad]; };
  let d = "";
  for (let k = 0; k < spokes; k++) { const [x, y] = pts(64, k); d += `M${cx} ${cy}L${x.toFixed(1)} ${y.toFixed(1)}`; }
  for (const r of rings) {
    for (let k = 0; k <= spokes; k++) {
      const [x, y] = pts(r, k % spokes);
      const [px, py] = pts(r * 0.93, (k - 0.5 + spokes) % spokes);
      d += k === 0 ? `M${x.toFixed(1)} ${y.toFixed(1)}` : `Q${px.toFixed(1)} ${py.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
    }
  }
  return d;
})();

function BackSvg({ back }: { back: string }) {
  const b = BACKS.find((x) => x.id === back) ?? BACKS[0];
  const id = `spi-clip-${b.id}`;
  return (
    <svg viewBox="0 0 100 140" className="spi-svg" aria-hidden>
      <defs><clipPath id={id}><rect x="6" y="6" width="88" height="128" rx="5" /></clipPath></defs>
      <rect x=".75" y=".75" width="98.5" height="138.5" rx="8" fill="#f7f9fc" stroke="#c3cad6" strokeWidth="1.5" />
      <rect x="6" y="6" width="88" height="128" rx="5" fill={b.base} />
      <g clipPath={`url(#${id})`}><path d={WEB} fill="none" stroke={b.line} strokeWidth=".9" opacity=".55" /></g>
      <rect x="9.5" y="9.5" width="81" height="121" rx="3.5" fill="none" stroke={b.line} strokeWidth=".8" opacity=".6" />
      <circle cx="50" cy="70" r="4" fill={b.line} opacity=".85" />
    </svg>
  );
}
export const CardBack = memo(BackSvg);
