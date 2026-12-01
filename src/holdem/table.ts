// Neon Ace Hold'em — a game at one table: a Sit & Go tournament (everyone starts with the same chips, the blinds go up
// every few hands, the last player with chips wins) or a cash game (fixed blinds; a computer player who runs out buys
// back in). Seat 0 is you. The button moves to the next player with chips each hand.
import { newHand, type Blinds, type HandState, type Limit } from "./rules";

export type Level = "easy" | "medium" | "hard";
export interface Player { id: string; name: string; initials: string; color: string; level: Level | "you"; stack: number; busted: boolean; place: number; buyins: number }
export type Speed = "standard" | "turbo" | "hyper" | "deep";
export interface Structure { levels: Blinds[]; hands: number }
export interface Game {
  kind: "sng" | "cash";
  limit: Limit;
  speed: Speed;
  players: Player[];
  button: number;
  handNo: number;
  level: number;
  structure: Structure;
  start: number;
  /** seats in the order they went out */
  out: number[];
  /** hands dealt to each seat, and how many it played voluntarily (put chips in before the flop beyond the blinds) */
  seen: number[];
  played: number[];
  over: boolean;
  winner: number;
}

const B = (sb: number, bb: number, ante = 0): Blinds => ({ sb, bb, ante });
/** the blind levels (antes from the 7th level) */
export const LADDER: Blinds[] = [
  B(10, 20), B(15, 30), B(25, 50), B(50, 100), B(75, 150), B(100, 200), B(150, 300, 25), B(200, 400, 50), B(300, 600, 75), B(400, 800, 100),
  B(600, 1200, 150), B(800, 1600, 200), B(1000, 2000, 250), B(1500, 3000, 400), B(2000, 4000, 500), B(3000, 6000, 750), B(4000, 8000, 1000),
  B(6000, 12000, 1500), B(8000, 16000, 2000), B(10000, 20000, 2500),
];
export const SPEEDS: Record<Speed, { label: string; start: number; hands: number; text: string }> = {
  standard: { label: "Standard", start: 1500, hands: 10, text: "1,500 chips, blinds up every 10 hands" },
  turbo: { label: "Turbo", start: 1500, hands: 6, text: "1,500 chips, blinds up every 6 hands" },
  hyper: { label: "Hyper", start: 600, hands: 4, text: "600 chips, blinds up every 4 hands" },
  deep: { label: "Deep stack", start: 3000, hands: 12, text: "3,000 chips, blinds up every 12 hands" },
};

export function newGame(kind: Game["kind"], limit: Limit, speed: Speed, players: Omit<Player, "stack" | "busted" | "place" | "buyins">[], rand: () => number = Math.random, cashBlinds: Blinds = B(10, 20)): Game {
  const sp = SPEEDS[speed];
  const start = kind === "cash" ? cashBlinds.bb * 100 : sp.start;
  return {
    kind, limit, speed, start, handNo: 0, level: 0, out: [], over: false, winner: -1, seen: players.map(() => 0), played: players.map(() => 0),
    structure: kind === "cash" ? { levels: [cashBlinds], hands: 1e9 } : { levels: LADDER, hands: sp.hands },
    players: players.map((p) => ({ ...p, stack: start, busted: false, place: 0, buyins: 1 })),
    button: Math.floor(rand() * players.length),
  };
}
export const blindsOf = (g: Game): Blinds => g.structure.levels[Math.min(g.level, g.structure.levels.length - 1)];
export const nextBlinds = (g: Game): Blinds | null => (g.kind === "cash" || g.level + 1 >= g.structure.levels.length ? null : g.structure.levels[g.level + 1]);
export const handsToNext = (g: Game) => g.structure.hands - (g.handNo % g.structure.hands);
export const alive = (g: Game) => g.players.map((p, i) => (!p.busted && p.stack > 0 ? i : -1)).filter((i) => i >= 0);

/** deal the next hand */
export function deal(g: Game, rand: () => number = Math.random): HandState {
  return newHand(g.limit, blindsOf(g), g.players.map((p) => (p.busted ? 0 : p.stack)), g.button, rand);
}

/** put a finished hand's chips back into the game: players with no chips go out (in a cash game the computer players
 *  buy back in), the blinds go up on schedule, and the button moves on */
export function settle(g0: Game, h: HandState, startStacks: readonly number[]): Game {
  const g: Game = { ...g0, players: g0.players.map((p, i) => ({ ...p, stack: h.seats[i] ? h.seats[i].stack : p.stack })), out: [...g0.out], seen: [...(g0.seen ?? g0.players.map(() => 0))], played: [...(g0.played ?? g0.players.map(() => 0))] };
  h.seats.forEach((s, i) => {
    if (!s.inHand) return;
    g.seen[i]++;
    if (h.log.some((a) => a.seat === i && a.street === "preflop" && (a.kind === "call" || a.kind === "raise" || a.kind === "bet"))) g.played[i]++;
  });
  const gone: number[] = [];
  g.players.forEach((p, i) => {
    if (p.busted || p.stack > 0) return;
    if (g.kind === "cash" && i !== 0) g.players[i] = { ...p, stack: g.start, buyins: p.buyins + 1 }; // a computer player buys back in
    else { g.players[i] = { ...p, busted: true }; gone.push(i); }
  });
  // everyone who went out this hand finishes below everyone still in; the one who started the hand with more chips
  // finishes higher
  gone.sort((a, b) => startStacks[a] - startStacks[b]);
  const left = alive(g).length;
  gone.forEach((i, k) => { g.players[i].place = left + gone.length - k; g.out.push(i); });
  g.handNo++;
  if (g.kind === "sng" && g.handNo % g.structure.hands === 0) g.level = Math.min(g.level + 1, g.structure.levels.length - 1);
  const live = alive(g);
  if (g.kind === "sng" && live.length === 1) { g.over = true; g.winner = live[0]; g.players[live[0]].place = 1; }
  if (g.players[0].busted) g.over = true;
  if (live.length >= 2) {
    const n = g.players.length;
    for (let k = 1; k <= n; k++) { const i = (h.button + k) % n; if (!g.players[i].busted && g.players[i].stack > 0) { g.button = i; break; } }
  }
  return g;
}

/** how often each seat plays a hand (null until it has been dealt a few) */
export const vpipOf = (g: Game): (number | null)[] => g.players.map((_, i) => ((g.seen?.[i] ?? 0) >= 8 ? (g.played[i] ?? 0) / g.seen[i] : null));
