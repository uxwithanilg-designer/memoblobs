// Neon Ace Hold'em progress on this device: the next Casino Tour event, the game in progress (resumed exactly where it
// was, mid-hand included), quick-game settings, stats, claimed challenges, card backs, emblems and table preferences.
// Coins are the site-wide MOMOBLOBS coins (useProfile).
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { HandState, Limit } from "./rules";
import type { Game, Level, Speed } from "./table";

/** what happened in a game so far (for the bonus missions) */
export interface Track { kos: number; bestPot: number; flush: boolean; straight: boolean; boat: boolean; bluff: boolean; shortest: boolean; worstLoss: number; hands: number }
export const freshTrack = (): Track => ({ kos: 0, bestPot: 0, flush: false, straight: false, boat: false, bluff: false, shortest: false, worstLoss: 0, hands: 0 });

export interface Saved {
  kind: "tour" | "sng" | "cash" | "daily";
  event: number;
  day: string;
  room: number;
  game: Game;
  hand: HandState | null;
  /** everyone's chips when the hand began */
  before: number[];
  track: Track;
  started: number;
}
export interface QuickSng { level: Level; seats: number; speed: Speed; limit: Limit; room: number }
export interface QuickCash { level: Level; seats: number; bb: number; limit: Limit; room: number }
export interface Stats {
  games: number; wins: number; cashes: number; hands: number; handsWon: number; showdowns: number; showdownsWon: number;
  biggestPot: number; kos: number; royal: number; quads: number; boats: number; flushes: number; straights: number;
  cashProfit: number; byLevel: Record<Level, { p: number; w: number }>; limits: Record<string, number>; mains: number;
}
export const freshStats = (): Stats => ({
  games: 0, wins: 0, cashes: 0, hands: 0, handsWon: 0, showdowns: 0, showdownsWon: 0, biggestPot: 0, kos: 0, royal: 0, quads: 0, boats: 0, flushes: 0, straights: 0,
  cashProfit: 0, byLevel: { easy: { p: 0, w: 0 }, medium: { p: 0, w: 0 }, hard: { p: 0, w: 0 } }, limits: {}, mains: 0,
});
export type Pace = "relaxed" | "normal" | "fast";
interface Data {
  event: number;
  cleared: number;
  current: Saved | null;
  sng: QuickSng;
  cash: QuickCash;
  stats: Stats;
  claimed: string[];
  backs: string[];
  back: string;
  emblems: string[];
  emblem: string;
  daily: Record<string, number>;
  pace: Pace;
  fourColor: boolean;
  helper: boolean;
  hints: boolean;
  autoNext: boolean;
}
interface Store extends Data {
  save: (s: Saved | null) => void;
  setSng: (q: QuickSng) => void;
  setCash: (q: QuickCash) => void;
  clearEvent: (n: number) => void;
  record: (f: (s: Stats) => Stats) => void;
  claim: (id: string) => void;
  own: (kind: "back" | "emblem", id: string) => void;
  equip: (kind: "back" | "emblem", id: string) => void;
  dailyDone: (day: string, place: number) => void;
  set: (p: Partial<Pick<Data, "pace" | "fourColor" | "helper" | "hints" | "autoNext">>) => void;
}
const FRESH: Data = {
  event: 1, cleared: 0, current: null,
  sng: { level: "medium", seats: 6, speed: "turbo", limit: "nl", room: 0 },
  cash: { level: "medium", seats: 6, bb: 20, limit: "nl", room: 0 },
  stats: freshStats(), claimed: [], backs: ["neon"], back: "neon", emblems: ["spade"], emblem: "spade", daily: {},
  pace: "normal", fourColor: false, helper: true, hints: true, autoNext: true,
};

export const useHoldem = create<Store>()(
  persist(
    (set) => ({
      ...FRESH,
      save: (s) => set({ current: s }),
      setSng: (sng) => set({ sng }),
      setCash: (cash) => set({ cash }),
      clearEvent: (n) => set((s) => ({ cleared: Math.max(s.cleared, n), event: Math.max(s.event, n + 1) })),
      record: (f) => set((s) => ({ stats: f({ ...s.stats, byLevel: { easy: { ...s.stats.byLevel.easy }, medium: { ...s.stats.byLevel.medium }, hard: { ...s.stats.byLevel.hard } }, limits: { ...s.stats.limits } }) })),
      claim: (id) => set((s) => (s.claimed.includes(id) ? s : { claimed: [...s.claimed, id] })),
      own: (kind, id) => set((s) => (kind === "back" ? (s.backs.includes(id) ? s : { backs: [...s.backs, id] }) : s.emblems.includes(id) ? s : { emblems: [...s.emblems, id] })),
      equip: (kind, id) => set(kind === "back" ? { back: id } : { emblem: id }),
      dailyDone: (day, place) => set((s) => ({ daily: { ...s.daily, [day]: Math.min(s.daily[day] ?? 99, place) } })),
      set: (p) => set(p),
    }),
    {
      name: "momoblobs-neonace", version: 1, storage: createJSONStorage(() => localStorage),
      migrate: (old) => ({ ...FRESH, ...(old as Partial<Data>) }) as Store,
      merge: (p, cur) => { const o = (p ?? {}) as Partial<Data>; return { ...cur, ...o, stats: { ...freshStats(), ...(o.stats ?? {}) }, sng: { ...FRESH.sng, ...(o.sng ?? {}) }, cash: { ...FRESH.cash, ...(o.cash ?? {}) } }; },
    },
  ),
);
export function useHoldemHydrated() {
  return useSyncExternalStore((cb) => useHoldem.persist.onFinishHydration(cb), () => useHoldem.persist.hasHydrated(), () => false);
}
