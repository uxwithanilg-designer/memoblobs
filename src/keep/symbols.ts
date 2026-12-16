// Ashkeep — the eight runes of the rune seals, as SVG paths in a 100×100 box. The rune scrolls in the dungeon are
// drawn with them (canvas Path2D) and the seal's stones show the same shapes, so you match what you read.
export const SYMBOLS: { name: string; d: string; evenodd?: boolean; col: string }[] = [
  { name: "MOON", d: "M62 8 A42 42 0 1 0 92 70 A33 33 0 1 1 62 8 Z", col: "#bfe0ff" },
  { name: "STAR", d: "M50 6 L61 38 L95 38 L67 58 L78 92 L50 71 L22 92 L33 58 L5 38 L39 38 Z", col: "#ffe07a" },
  { name: "EYE", d: "M4 50 Q50 6 96 50 Q50 94 4 50 Z M34 50 A16 16 0 1 0 66 50 A16 16 0 1 0 34 50 Z", evenodd: true, col: "#9affc8" },
  { name: "CROWN", d: "M10 80 L10 28 L30 52 L50 18 L70 52 L90 28 L90 80 Z", col: "#ffc84a" },
  { name: "FLAME", d: "M50 4 C70 30 86 45 80 68 C76 88 62 96 50 96 C38 96 24 88 20 68 C16 48 38 40 40 22 C48 34 52 40 50 4 Z", col: "#ff8a4a" },
  { name: "SHIELD", d: "M14 10 L86 10 L86 46 C86 70 68 86 50 96 C32 86 14 70 14 46 Z", col: "#7ad8ff" },
  { name: "TOWER", d: "M22 94 L22 32 L14 32 L14 8 L28 8 L28 18 L42 18 L42 8 L58 8 L58 18 L72 18 L72 8 L86 8 L86 32 L78 32 L78 94 Z M40 94 L40 68 A10 10 0 0 1 60 68 L60 94 Z", evenodd: true, col: "#ff8a8a" },
  { name: "BELL", d: "M50 8 C30 8 26 30 26 46 C26 62 18 70 12 76 L88 76 C82 70 74 62 74 46 C74 30 70 8 50 8 Z M40 82 A10 10 0 0 0 60 82 Z", col: "#d8b8ff" },
];
