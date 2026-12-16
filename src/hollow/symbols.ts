// Hollowmere Grand — the eight symbols of the cipher locks, as SVG paths in a 100×100 box. The code notes on the walls
// are drawn with them (canvas Path2D) and the lock's keypad shows the same shapes, so you match what you read.
export const SYMBOLS: { name: string; d: string; evenodd?: boolean; col: string }[] = [
  { name: "MOON", d: "M62 8 A42 42 0 1 0 92 70 A33 33 0 1 1 62 8 Z", col: "#bfe0ff" },
  { name: "STAR", d: "M50 6 L61 38 L95 38 L67 58 L78 92 L50 71 L22 92 L33 58 L5 38 L39 38 Z", col: "#ffe07a" },
  { name: "EYE", d: "M4 50 Q50 6 96 50 Q50 94 4 50 Z M34 50 A16 16 0 1 0 66 50 A16 16 0 1 0 34 50 Z", evenodd: true, col: "#9affc8" },
  { name: "CROWN", d: "M10 80 L10 28 L30 52 L50 18 L70 52 L90 28 L90 80 Z", col: "#ffc84a" },
  { name: "FLAME", d: "M50 4 C70 30 86 45 80 68 C76 88 62 96 50 96 C38 96 24 88 20 68 C16 48 38 40 40 22 C48 34 52 40 50 4 Z", col: "#ff8a4a" },
  { name: "DIAMOND", d: "M50 5 L88 50 L50 95 L12 50 Z", col: "#7ad8ff" },
  { name: "HEART", d: "M50 88 C20 66 6 48 10 30 C14 14 36 10 50 28 C64 10 86 14 90 30 C94 48 80 66 50 88 Z", col: "#ff6a8a" },
  { name: "BELL", d: "M50 8 C30 8 26 30 26 46 C26 62 18 70 12 76 L88 76 C82 70 74 62 74 46 C74 30 70 8 50 8 Z M40 82 A10 10 0 0 0 60 82 Z", col: "#d8b8ff" },
];
