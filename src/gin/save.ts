// Gin Rummy Lounge progress on this device: the next circuit table, the match in progress (resumed exactly where it
// was, mid-hand included), quick-match settings, stats, claimed challenges, card backs and table preferences.
// Coins are the site-wide MOMOBLOBS coins (useProfile).
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Card } from "./cards";
import type { Level } from "./ai";
import { DEFAULT_RULES, type HandState, type MatchState, type Rules } from "./rules";

export interface MissionTrack { gins: number; undercuts: number; undercutAgainst: number; streak: number; maxStreak: number; lowKnock: boolean; bigHand: boolean }
export const freshTrack = (): MissionTrack => ({ gins: 0, undercuts: 0, undercutAgainst: 0, streak: 0, maxStreak: 0, lowKnock: false, bigHand: false });

export interface Saved {
  kind: "circuit" | "quick";
  table: number;
  level: Level;
  rules: Rules;
  opp: string;
  match: MatchState;
  hand: HandState | null;
  order: Card[];
  track: MissionTrack;
  started: number;
}
export interface QuickSetup { level: Level; rules: Rules; opp: string }
export interface Stats {
  matches: number; matchWins: number; hands: number; handWins: number; gins: number; bigGins: number; knocks: number;
  undercuts: number; undercutAgainst: number; shutouts: number; streak: number; bestStreak: number; points: number;
  byLevel: Record<Level, { p: number; w: number }>;
  modes: Record<string, number>;
}
const freshStats = (): Stats => ({ matches: 0, matchWins: 0, hands: 0, handWins: 0, gins: 0, bigGins: 0, knocks: 0, undercuts: 0, undercutAgainst: 0, shutouts: 0, streak: 0, bestStreak: 0, points: 0, byLevel: { easy: { p: 0, w: 0 }, medium: { p: 0, w: 0 }, hard: { p: 0, w: 0 } }, modes: {} });

export type SortMode = "melds" | "suit" | "rank";
export type Speed = "relaxed" | "normal" | "fast";
interface GinData {
  table: number;
  cleared: number;
  current: Saved | null;
  quick: QuickSetup;
  stats: Stats;
  claimed: string[];
  backs: string[];
  back: string;
  sort: SortMode;
  hints: boolean;
  speed: Speed;
  seenHelp: boolean;
}
interface GinStore extends GinData {
  save: (s: Saved | null) => void;
  setQuick: (q: QuickSetup) => void;
  clearTable: (n: number) => void;
  record: (f: (s: Stats) => Stats) => void;
  claim: (id: string) => void;
  own: (id: string) => void;
  equip: (id: string) => void;
  setSort: (s: SortMode) => void;
  setHints: (b: boolean) => void;
  setSpeed: (s: Speed) => void;
  sawHelp: () => void;
}
const FRESH: GinData = {
  table: 1, cleared: 0, current: null, quick: { level: "medium", rules: { ...DEFAULT_RULES }, opp: "clara" }, stats: freshStats(), claimed: [],
  backs: ["navy"], back: "navy", sort: "melds", hints: true, speed: "normal", seenHelp: false,
};

export const useGin = create<GinStore>()(
  persist(
    (set) => ({
      ...FRESH,
      save: (s) => set({ current: s }),
      setQuick: (q) => set({ quick: q }),
      clearTable: (n) => set((s) => ({ cleared: Math.max(s.cleared, n), table: Math.max(s.table, n + 1) })),
      record: (f) => set((s) => ({ stats: f({ ...s.stats, byLevel: { ...s.stats.byLevel }, modes: { ...s.stats.modes } }) })),
      claim: (id) => set((s) => (s.claimed.includes(id) ? s : { claimed: [...s.claimed, id] })),
      own: (id) => set((s) => (s.backs.includes(id) ? s : { backs: [...s.backs, id] })),
      equip: (id) => set({ back: id }),
      setSort: (sort) => set({ sort }),
      setHints: (hints) => set({ hints }),
      setSpeed: (speed) => set({ speed }),
      sawHelp: () => set({ seenHelp: true }),
    }),
    {
      name: "momoblobs-ginlounge", version: 1, storage: createJSONStorage(() => localStorage),
      migrate: (old) => ({ ...FRESH, ...(old as Partial<GinData>) }) as GinStore,
      merge: (p, cur) => { const o = (p ?? {}) as Partial<GinData>; return { ...cur, ...o, stats: { ...freshStats(), ...(o.stats ?? {}) } }; },
    },
  ),
);
export function useGinHydrated() {
  return useSyncExternalStore((cb) => useGin.persist.onFinishHydration(cb), () => useGin.persist.hasHydrated(), () => false);
}
