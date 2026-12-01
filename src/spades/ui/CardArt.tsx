"use client";
// Spades Night card art, all drawn here in SVG (no image files): warm white faces with a fine copper border, classic
// pip layouts, original art-deco court cards (a stepped arch over a sunburst, a deco crown, fan or plume, double-ended
// like a real court card), a sunburst Ace of Spades and eight card backs. Suits are paths, never text glyphs, so they
// can't turn into emoji.
import { memo } from "react";
import { RANK_LABEL, isRed, rankOf, suitOf, type Card } from "../cards";

const RED = "#b0142e", BLACK = "#15141a", COPPER = "#b8743f", BRASS = "#d7a75e";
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
const SERIF = "'Didot','Bodoni 72','Times New Roman','Noto Serif','Liberation Serif',serif";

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

/** the deco emblem of a court card, drawn in a 36 × 24 box: a stepped crown (K), a fan (Q), a plume (J) */
function Emblem({ r, col }: { r: number; col: string }) {
  if (r === 13) return (
    <g>
      <path d="M2 22V10l6 5 5-11 5 8 5-8 5 11 6-5v12Z" fill={BRASS} stroke="#6e4a1c" strokeWidth="1" strokeLinejoin="round" />
      <path d="M2 22h32" stroke="#6e4a1c" strokeWidth="1.2" />
      <path d="M8 18h20" stroke="#fff2d0" strokeWidth=".9" opacity=".8" />
      <rect x="15.5" y="14" width="5" height="5" transform="rotate(45 18 16.5)" fill={col} stroke="#6e4a1c" strokeWidth=".7" />
    </g>
  );
  if (r === 12) return (
    <g>
      <path d="M18 23 2 10A22 22 0 0 1 34 10Z" fill={BRASS} stroke="#6e4a1c" strokeWidth="1" strokeLinejoin="round" />
      {[-48, -24, 0, 24, 48].map((a) => <path key={a} d="M18 23V4" transform={`rotate(${a} 18 23)`} stroke="#6e4a1c" strokeWidth=".8" />)}
      <circle cx="18" cy="23" r="3" fill={col} stroke="#6e4a1c" strokeWidth=".8" />
    </g>
  );
  return (
    <g>
      <path d="M18 23C10 18 9 8 18 1c9 7 8 17 0 22Z" fill={BRASS} stroke="#6e4a1c" strokeWidth="1" />
      <path d="M18 21V4M18 8l-4-3M18 12l-5-3M18 16l-5-3M18 8l4-3M18 12l5-3M18 16l5-3" fill="none" stroke="#6e4a1c" strokeWidth=".8" />
      <path d="M9 23h18" stroke={col} strokeWidth="2.2" strokeLinecap="round" />
    </g>
  );
}

/** one half of a court card (the other half is the same, turned round) */
function CourtHalf({ r, s, col }: { r: number; s: number; col: string }) {
  return (
    <g>
      {/* sunburst inside the stepped arch */}
      <g stroke={COPPER} strokeWidth=".7" opacity=".55">
        {Array.from({ length: 11 }, (_, i) => { const a = Math.PI * (0.08 + (0.84 * i) / 10); return <path key={i} d={`M50 68L${50 - Math.cos(a) * 40} ${68 - Math.sin(a) * 46}`} />; })}
      </g>
      <path d="M22 68V30h6v-6h6v-6h32v6h6v6h6v38" fill="none" stroke={col} strokeWidth="1.3" strokeLinejoin="miter" />
      <path d="M26 68V33h6v-6h6v-5h24v5h6v6h6v35" fill="none" stroke={BRASS} strokeWidth=".8" />
      <g transform="translate(32 21)"><Emblem r={r} col={col} /></g>
      <text x="50" y="64" textAnchor="middle" fontSize="23" fontWeight="700" fill={col} fontFamily={SERIF} letterSpacing="1">{RANK_LABEL[r]}</text>
      <Pip suit={s} x={36} y={57} s={9} />
      <Pip suit={s} x={64} y={57} s={9} />
    </g>
  );
}

function Court({ c }: { c: Card }) {
  const r = rankOf(c), s = suitOf(c), col = isRed(c) ? RED : BLACK;
  return (
    <g>
      <rect x="17" y="12" width="66" height="116" rx="4" fill={isRed(c) ? "#fdf1ec" : "#f1f0f3"} stroke={col} strokeWidth="1.4" />
      <CourtHalf r={r} s={s} col={col} />
      <g transform="rotate(180 50 70)"><CourtHalf r={r} s={s} col={col} /></g>
      <path d="M20 70h60" stroke={COPPER} strokeWidth="1.1" />
      <rect x="46.5" y="66.5" width="7" height="7" transform="rotate(45 50 70)" fill={BRASS} stroke="#6e4a1c" strokeWidth=".7" />
    </g>
  );
}

function AceOfSpades() {
  return (
    <g>
      <g stroke={COPPER} strokeWidth=".8" opacity=".55">
        {Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return <path key={i} d={`M${50 + Math.cos(a) * 22} ${70 + Math.sin(a) * 22}L${50 + Math.cos(a) * 34} ${70 + Math.sin(a) * 34}`} />; })}
      </g>
      <circle cx="50" cy="70" r="35.5" fill="none" stroke={BRASS} strokeWidth="1.2" />
      <circle cx="50" cy="70" r="21" fill="none" stroke={COPPER} strokeWidth=".9" />
      <Pip suit={0} x={50} y={70} s={36} />
      <path d="M50 56.5l2.2 4.5-2.2 4.5-2.2-4.5Z" fill={BRASS} />
    </g>
  );
}

function FaceSvg({ c }: { c: Card }) {
  const r = rankOf(c), s = suitOf(c), col = isRed(c) ? RED : BLACK;
  const idx = (
    <g>
      <text x="10" y="20.5" textAnchor="middle" fontSize={r === 10 ? 15 : 18} fontWeight="700" fill={col} fontFamily={SERIF} letterSpacing={r === 10 ? -1.2 : 0}>{RANK_LABEL[r]}</text>
      <Pip suit={s} x={10} y={30.5} s={11} />
    </g>
  );
  return (
    <svg viewBox="0 0 100 140" className="spd-svg" aria-hidden>
      <rect x=".75" y=".75" width="98.5" height="138.5" rx="7.5" fill="url(#spd-face)" stroke="#d2c3ad" strokeWidth="1.5" />
      <rect x="3.5" y="3.5" width="93" height="133" rx="5.5" fill="none" stroke={COPPER} strokeWidth=".6" opacity=".45" />
      {r === 14 ? (s === 0 ? <AceOfSpades /> : <Pip suit={s} x={50} y={70} s={34} />)
        : r > 10 ? <Court c={c} /> : LAYOUT[r].map(([x, y], i) => <Pip key={i} suit={s} x={x} y={y} s={r >= 9 ? 17 : 19} flip={y > 70} />)}
      {idx}
      <g transform="rotate(180 50 70)">{idx}</g>
    </svg>
  );
}
export const CardFace = memo(FaceSvg);

export const BACKS: { id: string; name: string; price: number; a: string; b: string; kind: string }[] = [
  { id: "crimson", name: "Crimson Spades", price: 0, a: "#7a1426", b: "#efb487", kind: "spades" },
  { id: "noir", name: "Noir Fans", price: 200, a: "#121116", b: "#d7a75e", kind: "fans" },
  { id: "sapphire", name: "Sapphire Sunburst", price: 400, a: "#14305e", b: "#b9d3ff", kind: "rays" },
  { id: "jade", name: "Jade Chevrons", price: 650, a: "#0f4a3c", b: "#c9efd8", kind: "chevrons" },
  { id: "copper", name: "Copper Lattice", price: 900, a: "#5a2c14", b: "#f2c28e", kind: "lattice" },
  { id: "plum", name: "Plum Rings", price: 1300, a: "#3e1640", b: "#f0b8e8", kind: "rings" },
  { id: "ivory", name: "Ivory Deco", price: 1800, a: "#efe5d1", b: "#8a5a2a", kind: "steps" },
  { id: "midnight", name: "Midnight Stars", price: 2500, a: "#141838", b: "#f3d98b", kind: "stars" },
];

/** shared <defs>: the face gradient and every back pattern (rendered once by the app) */
export function CardDefs() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden>
      <defs>
        <linearGradient id="spd-face" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fffdf8" /><stop offset="1" stopColor="#f7efe2" />
        </linearGradient>
        {BACKS.map((b) => (
          <pattern key={b.id} id={`spd-pat-${b.id}`} width="12" height="12" patternUnits="userSpaceOnUse">
            <rect width="12" height="12" fill={b.a} />
            {b.kind === "spades" && <path d="M6 1.6C6 1.6 2.2 4.5 2.2 6.6c0 1.2 1 1.9 2 1.9.8 0 1.3-.4 1.6-.9-.1 1-.5 1.7-1.2 2.2h2.8c-.7-.5-1.1-1.2-1.2-2.2.3.5.8.9 1.6.9 1 0 2-.7 2-1.9C9.8 4.5 6 1.6 6 1.6Z" fill={b.b} opacity=".42" />}
            {b.kind === "fans" && <><path d="M0 12A6 6 0 0 1 12 12" fill="none" stroke={b.b} strokeWidth=".8" opacity=".8" /><path d="M3 12A3 3 0 0 1 9 12" fill="none" stroke={b.b} strokeWidth=".6" opacity=".6" /><path d="M6 6V12" stroke={b.b} strokeWidth=".4" opacity=".5" /></>}
            {b.kind === "rays" && <><path d="M6 6 0 0M6 6 12 0M6 6 0 12M6 6 12 12M6 6V0M6 6H12" stroke={b.b} strokeWidth=".5" opacity=".55" /><circle cx="6" cy="6" r="1.3" fill={b.b} opacity=".7" /></>}
            {b.kind === "chevrons" && <path d="M0 4 6 8 12 4M0 10 6 14 12 10" fill="none" stroke={b.b} strokeWidth=".8" opacity=".6" />}
            {b.kind === "lattice" && <path d="M0 6 6 0 12 6 6 12Z" fill="none" stroke={b.b} strokeWidth=".7" opacity=".7" />}
            {b.kind === "rings" && <><circle cx="6" cy="6" r="4" fill="none" stroke={b.b} strokeWidth=".7" opacity=".7" /><circle cx="0" cy="0" r="2" fill={b.b} opacity=".35" /><circle cx="12" cy="12" r="2" fill={b.b} opacity=".35" /></>}
            {b.kind === "steps" && <path d="M0 12V8h3V5h3V2h3v3h3" fill="none" stroke={b.b} strokeWidth=".7" opacity=".65" />}
            {b.kind === "stars" && <path d="M6 2l1 3h3l-2.5 2 1 3L6 8.2 3.5 10l1-3L2 5h3Z" fill={b.b} opacity=".55" />}
          </pattern>
        ))}
      </defs>
    </svg>
  );
}

function BackSvg({ back }: { back: string }) {
  const b = BACKS.find((x) => x.id === back) ?? BACKS[0];
  return (
    <svg viewBox="0 0 100 140" className="spd-svg" aria-hidden>
      <rect x=".75" y=".75" width="98.5" height="138.5" rx="7.5" fill="#fbf6ee" stroke="#d2c3ad" strokeWidth="1.5" />
      <rect x="6" y="6" width="88" height="128" rx="4.5" fill={`url(#spd-pat-${b.id})`} stroke={b.b} strokeWidth="1.4" />
      <path d="M12 12h76v116H12Z" fill="none" stroke={b.b} strokeWidth=".7" opacity=".7" />
      <path d="M12 22h6v-4h4v-6M88 22h-6v-4h-4v-6M12 118h6v4h4v6M88 118h-6v4h-4v6" fill="none" stroke={b.b} strokeWidth="1" opacity=".85" />
      <g transform="translate(50 70)">
        <path d="M0-24 17-12V12L0 24-17 12V-12Z" fill={b.a} stroke={b.b} strokeWidth="1.3" />
        <path d="M0-19 13-9.5V9.5L0 19-13 9.5V-9.5Z" fill="none" stroke={b.b} strokeWidth=".6" opacity=".7" />
        <path d={SUIT_PATH[0]} fill={b.b} transform="translate(-9 -9) scale(.18)" />
      </g>
    </svg>
  );
}
export const CardBack = memo(BackSvg);

/** a small card for menus and sheets */
export function MiniCard({ c, back, w = 44 }: { c: Card | null; back?: string; w?: number }) {
  return <span className="spd-mini" style={{ width: w, height: w * 1.4 }}>{c === null ? <CardBack back={back ?? "crimson"} /> : <CardFace c={c} />}</span>;
}
