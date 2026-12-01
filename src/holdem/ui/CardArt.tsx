"use client";
// Neon Ace Hold'em art, all drawn here in SVG (no image files): poker cards with jumbo corner indices (easy to read on
// a phone, with an optional four-colour deck), bold court cards with a crest, neon card backs, casino chips in eight
// colours, the dealer button and the player emblems you can unlock. Suits are paths, never text glyphs.
import { memo } from "react";
import { RANK_LABEL, rankOf, suitOf, type Card } from "../cards";

export const SUIT_PATH = [
  "M50 3C50 3 6 36 6 60c0 14 11 22 23 22 9 0 15-4 18-10-1 11-6 19-14 25h34c-8-6-13-14-14-25 3 6 9 10 18 10 12 0 23-8 23-22C94 36 50 3 50 3Z",
  "M50 92C22 70 4 52 4 31 4 15 16 5 30 5c9 0 16 5 20 13 4-8 11-13 20-13 14 0 26 10 26 26 0 21-18 39-46 61Z",
  "M50 2C62 20 76 36 92 50 76 64 62 80 50 98 38 80 24 64 8 50 24 36 38 20 50 2Z",
  "M50 4a20 20 0 0 1 17 30 20 20 0 1 1-12 34c1 11 6 19 14 25H31c8-6 13-14 14-25a20 20 0 1 1-12-34A20 20 0 0 1 50 4Z",
];
const TWO = ["#16161c", "#d0142b", "#d0142b", "#16161c"];
const FOUR = ["#16161c", "#d0142b", "#1565c0", "#16803a"];
export const suitColor = (s: number, four: boolean) => (four ? FOUR : TWO)[s];
const FONT = "'Arial Black','Helvetica Neue',Arial,'Liberation Sans',sans-serif";

export function Pip({ suit, x, y, s, fill }: { suit: number; x: number; y: number; s: number; fill: string }) {
  return <path d={SUIT_PATH[suit]} fill={fill} transform={`translate(${x - s / 2} ${y - s / 2}) scale(${s / 100})`} />;
}

/** the crest of a court card (King: crown, Queen: tiara, Jack: a star badge), drawn in a 40 × 30 box */
function Crest({ r, col }: { r: number; col: string }) {
  if (r === 13) return <g><path d="M3 27 5 8l8 8 7-14 7 14 8-8 2 19Z" fill="#f2c14e" stroke="#7a5512" strokeWidth="1.4" strokeLinejoin="round" /><rect x="3" y="24" width="34" height="5" rx="1.5" fill={col} /></g>;
  if (r === 12) return <g><path d="M4 27Q20-6 36 27Z" fill="#f2c14e" stroke="#7a5512" strokeWidth="1.4" /><circle cx="20" cy="11" r="4" fill={col} /><circle cx="11" cy="19" r="2.2" fill="#fff" /><circle cx="29" cy="19" r="2.2" fill="#fff" /></g>;
  return <g><path d="M20 2l5 10 11 1.6-8 7.8 1.9 11L20 27l-9.9 5.4L12 21.4 4 13.6 15 12Z" fill="#f2c14e" stroke="#7a5512" strokeWidth="1.4" strokeLinejoin="round" /><circle cx="20" cy="16" r="4" fill={col} /></g>;
}

function FaceSvg({ c, four }: { c: Card; four: boolean }) {
  const r = rankOf(c), s = suitOf(c), col = suitColor(s, four);
  const court = r >= 11 && r <= 13;
  return (
    <svg viewBox="0 0 100 140" className="hld-svg" aria-hidden>
      <rect x=".75" y=".75" width="98.5" height="138.5" rx="9" fill="#fdfdfb" stroke="#cfd2da" strokeWidth="1.5" />
      <text x={r === 10 ? 4 : 8} y="40" fontSize={r === 10 ? 36 : 40} fontWeight="900" fill={col} fontFamily={FONT} letterSpacing={r === 10 ? -3 : 0}>{RANK_LABEL[r]}</text>
      <Pip suit={s} x={21} y={58} s={24} fill={col} />
      {court ? (
        <g>
          <rect x="44" y="64" width="50" height="70" rx="6" fill={four ? `${col}18` : s & 1 || s === 2 ? "#fdecee" : "#eef0f6"} stroke={col} strokeWidth="1.4" />
          <g transform="translate(49 70)"><Crest r={r} col={col} /></g>
          <Pip suit={s} x={69} y={116} s={26} fill={col} />
        </g>
      ) : r === 14 ? (
        <g>
          <circle cx="66" cy="99" r="29" fill="none" stroke={col} strokeWidth="1.3" opacity=".35" />
          <Pip suit={s} x={66} y={99} s={46} fill={col} />
        </g>
      ) : <Pip suit={s} x={68} y={102} s={50} fill={col} />}
    </svg>
  );
}
export const CardFace = memo(FaceSvg);

export const BACKS: { id: string; name: string; price: number; a: string; b: string; c: string; kind: string }[] = [
  { id: "neon", name: "Neon Night", price: 0, a: "#14122e", b: "#ff4fd8", c: "#4fe3ff", kind: "lines" },
  { id: "royal", name: "Royal Purple", price: 200, a: "#2d1250", b: "#ffd24d", c: "#b98cff", kind: "diamonds" },
  { id: "ruby", name: "Ruby Strip", price: 400, a: "#5a0b1d", b: "#ffb3c1", c: "#ff4d6d", kind: "stripes" },
  { id: "emerald", name: "Emerald Felt", price: 650, a: "#0c3b2b", b: "#9ff0c8", c: "#f2c14e", kind: "diamonds" },
  { id: "gold", name: "Gold Rush", price: 900, a: "#191408", b: "#f2c14e", c: "#fff1b8", kind: "sun" },
  { id: "ocean", name: "Ocean Lights", price: 1300, a: "#08263f", b: "#6bd3ff", c: "#ffffff", kind: "waves" },
  { id: "chevron", name: "Chevron Glow", price: 1800, a: "#1a1a1a", b: "#ff8a3d", c: "#ffd24d", kind: "chevrons" },
  { id: "stars", name: "Starlight", price: 2500, a: "#0d1030", b: "#fff3b0", c: "#8ab4ff", kind: "stars" },
];

/** shared <defs>: every back pattern and the chip gradient (rendered once by the app) */
export function ArtDefs() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden>
      <defs>
        {BACKS.map((b) => (
          <pattern key={b.id} id={`hld-pat-${b.id}`} width="14" height="14" patternUnits="userSpaceOnUse">
            <rect width="14" height="14" fill={b.a} />
            {b.kind === "lines" && <><path d="M0 14 14 0" stroke={b.b} strokeWidth=".8" opacity=".55" /><path d="M0 0 14 14" stroke={b.c} strokeWidth=".6" opacity=".4" /></>}
            {b.kind === "diamonds" && <path d="M7 1 13 7 7 13 1 7Z" fill="none" stroke={b.b} strokeWidth=".8" opacity=".6" />}
            {b.kind === "stripes" && <path d="M0 3H14M0 10H14" stroke={b.c} strokeWidth="2" opacity=".35" />}
            {b.kind === "sun" && <><circle cx="7" cy="7" r="2" fill={b.b} opacity=".5" /><path d="M7 0V3M7 11V14M0 7H3M11 7H14" stroke={b.b} strokeWidth=".7" opacity=".5" /></>}
            {b.kind === "waves" && <path d="M0 7q3.5-4 7 0t7 0" fill="none" stroke={b.b} strokeWidth=".9" opacity=".6" />}
            {b.kind === "chevrons" && <path d="M0 4 7 9 14 4" fill="none" stroke={b.b} strokeWidth="1" opacity=".6" />}
            {b.kind === "stars" && <path d="M7 2l1.2 3.3h3.3L8.8 7.4l1 3.3L7 8.8l-2.8 1.9 1-3.3-2.7-2.1h3.3Z" fill={b.b} opacity=".55" />}
          </pattern>
        ))}
        <radialGradient id="hld-chip-shine" cx=".35" cy=".3" r=".8">
          <stop offset="0" stopColor="#fff" stopOpacity=".45" /><stop offset=".6" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
    </svg>
  );
}

function BackSvg({ back }: { back: string }) {
  const b = BACKS.find((x) => x.id === back) ?? BACKS[0];
  return (
    <svg viewBox="0 0 100 140" className="hld-svg" aria-hidden>
      <rect x=".75" y=".75" width="98.5" height="138.5" rx="9" fill="#f7f7fa" stroke="#cfd2da" strokeWidth="1.5" />
      <rect x="6" y="6" width="88" height="128" rx="6" fill={`url(#hld-pat-${b.id})`} stroke={b.b} strokeWidth="1.6" />
      <rect x="11" y="11" width="78" height="118" rx="4" fill="none" stroke={b.c} strokeWidth=".8" opacity=".75" />
      <g transform="translate(50 70)">
        <circle r="21" fill={b.a} stroke={b.b} strokeWidth="2" />
        <circle r="16" fill="none" stroke={b.c} strokeWidth=".9" />
        <path d={SUIT_PATH[0]} fill={b.b} transform="translate(-11 -11) scale(.22)" />
      </g>
    </svg>
  );
}
export const CardBack = memo(BackSvg);

// ---------------------------------------------------------------- chips
export const CHIPS: { v: number; a: string; b: string }[] = [
  { v: 25000, a: "#1f6fd1", b: "#e8f1ff" }, { v: 5000, a: "#f07a1a", b: "#fff3e0" }, { v: 1000, a: "#f2c14e", b: "#3b2a00" }, { v: 500, a: "#7c3aed", b: "#f2e8ff" },
  { v: 100, a: "#1b1b1f", b: "#f2c14e" }, { v: 25, a: "#18a058", b: "#eafff3" }, { v: 5, a: "#d0142b", b: "#ffeef0" }, { v: 1, a: "#f4f4f4", b: "#2257a8" },
];
/** the chips that make up an amount (largest first, at most `max`) */
export function chipsFor(amount: number, max = 7): typeof CHIPS {
  const out: typeof CHIPS = [];
  let left = amount;
  for (const ch of CHIPS) { while (left >= ch.v && out.length < max) { out.push(ch); left -= ch.v; } }
  if (!out.length && amount > 0) out.push(CHIPS[CHIPS.length - 1]);
  return out.reverse();
}
export function Chip({ a, b, size = 22 }: { a: string; b: string; size?: number }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden style={{ display: "block" }}>
      <circle cx="20" cy="20" r="19" fill={a} stroke="rgba(0,0,0,.45)" strokeWidth="1" />
      {[0, 1, 2, 3, 4, 5].map((k) => <rect key={k} x="17" y="1.5" width="6" height="7" rx="1" fill={b} transform={`rotate(${k * 60} 20 20)`} />)}
      <circle cx="20" cy="20" r="12" fill={a} stroke={b} strokeWidth="1.6" strokeDasharray="3 2.2" />
      <circle cx="20" cy="20" r="19" fill="url(#hld-chip-shine)" />
    </svg>
  );
}
/** a little stack of chips for an amount */
export function ChipStack({ amount, size = 22, max = 6 }: { amount: number; size?: number; max?: number }) {
  const chips = chipsFor(amount, max);
  return (
    <span className="hld-stack" style={{ width: size, height: size + (chips.length - 1) * size * 0.16 }}>
      {chips.map((ch, i) => <span key={i} style={{ bottom: i * size * 0.16 }}><Chip a={ch.a} b={ch.b} size={size} /></span>)}
    </span>
  );
}
export function DealerButton({ size = 24 }: { size?: number }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden style={{ display: "block" }}>
      <circle cx="20" cy="20" r="18.5" fill="#fbfbf7" stroke="#9aa0ad" strokeWidth="1.5" />
      <circle cx="20" cy="20" r="14" fill="none" stroke="#c9ced8" strokeWidth="1" />
      <text x="20" y="26.5" textAnchor="middle" fontSize="17" fontWeight="900" fill="#1b1b22" fontFamily={FONT}>D</text>
    </svg>
  );
}

// ---------------------------------------------------------------- emblems (your picture at the table)
export const EMBLEMS: { id: string; name: string; price: number; win?: number; a: string; b: string }[] = [
  { id: "spade", name: "Black Spade", price: 0, a: "#2a2d3a", b: "#f2f2f2" },
  { id: "heart", name: "Red Heart", price: 150, a: "#7a1022", b: "#ff6b81" },
  { id: "diamond", name: "Blue Diamond", price: 250, a: "#0e3a6b", b: "#6bd3ff" },
  { id: "club", name: "Lucky Club", price: 350, a: "#0d4a2a", b: "#7dffb3" },
  { id: "dice", name: "Lucky Dice", price: 600, a: "#3a1a5e", b: "#ffffff" },
  { id: "seven", name: "Triple Seven", price: 900, a: "#5a0b1d", b: "#ffd24d" },
  { id: "star", name: "Neon Star", price: 1200, a: "#14122e", b: "#ff4fd8" },
  { id: "moon", name: "Midnight Moon", price: 1600, a: "#0b1a3a", b: "#fff1b8" },
  { id: "bolt", name: "Lightning", price: 2200, a: "#191408", b: "#f2c14e" },
  { id: "crown", name: "King of the Table", price: 0, win: 3, a: "#3b2a00", b: "#ffd24d" },
  { id: "gem", name: "High Roller Gem", price: 0, win: 6, a: "#2d1250", b: "#d58bff" },
  { id: "ace", name: "Ace High", price: 0, win: 12, a: "#08080c", b: "#ffd98a" },
];
function EmblemSvg({ id }: { id: string }) {
  const e = EMBLEMS.find((x) => x.id === id) ?? EMBLEMS[0];
  const icon = (() => {
    switch (e.id) {
      case "spade": return <path d={SUIT_PATH[0]} fill={e.b} transform="translate(25 24) scale(.5)" />;
      case "heart": return <path d={SUIT_PATH[1]} fill={e.b} transform="translate(25 26) scale(.5)" />;
      case "diamond": return <path d={SUIT_PATH[2]} fill={e.b} transform="translate(25 25) scale(.5)" />;
      case "club": return <path d={SUIT_PATH[3]} fill={e.b} transform="translate(25 24) scale(.5)" />;
      case "dice": return <g><rect x="28" y="28" width="44" height="44" rx="9" fill={e.b} />{[[39, 39], [61, 61], [50, 50], [61, 39], [39, 61]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="4.2" fill={e.a} />)}</g>;
      case "seven": return <text x="50" y="68" textAnchor="middle" fontSize="44" fontWeight="900" fill={e.b} fontFamily={FONT}>777</text>;
      case "star": return <path d="M50 20l9 19 21 3-15 15 4 21-19-10-19 10 4-21-15-15 21-3Z" fill={e.b} />;
      case "moon": return <path d="M60 22a29 29 0 1 0 18 46 24 24 0 1 1-18-46Z" fill={e.b} />;
      case "bolt": return <path d="M56 18 30 56h17l-6 26 29-40H52Z" fill={e.b} />;
      case "crown": return <g><path d="M24 70 27 34l13 14 10-22 10 22 13-14 3 36Z" fill={e.b} /><rect x="24" y="66" width="52" height="8" rx="2" fill={e.b} /></g>;
      case "gem": return <g><path d="M30 40 40 28h20l10 12-20 32Z" fill={e.b} /><path d="M30 40h40M40 28l10 44M60 28 50 72" stroke={e.a} strokeWidth="2" fill="none" /></g>;
      default: return <text x="50" y="66" textAnchor="middle" fontSize="38" fontWeight="900" fill={e.b} fontFamily={FONT}>A</text>;
    }
  })();
  return (
    <svg viewBox="0 0 100 100" className="hld-svg" aria-hidden>
      <circle cx="50" cy="50" r="48" fill={e.a} />
      <circle cx="50" cy="50" r="43" fill="none" stroke={e.b} strokeWidth="2" opacity=".5" />
      {icon}
    </svg>
  );
}
export const Emblem = memo(EmblemSvg);

/** a small card for menus */
export function MiniCard({ c, back, w = 44, four = false }: { c: Card | null; back?: string; w?: number; four?: boolean }) {
  return <span className="hld-mini" style={{ width: w, height: w * 1.4 }}>{c === null ? <CardBack back={back ?? "neon"} /> : <CardFace c={c} four={four} />}</span>;
}
