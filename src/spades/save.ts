// Spades Night progress on this device: the next club table, the match in progress (resumed exactly where it was,
// mid-hand included), quick-match settings, stats, claimed challenges, card backs and table preferences. Coins are
// the site-wide MOMOBLOBS coins (useProfile).
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Level } from "./ai";
import { DEFAULT_RULES, type HandState, type MatchState, type Rules } from "./rules";

export interface Saved {
  kind: "club" | "quick";
  table: number;
  /** the opponents' level and your partner's */
  level: Level;
  partnerLevel: Level;
  rules: Rules;
  /** player ids: [partner, left opponent, right opponent] */
  cast: [string, string, string];
  room: number;
  match: MatchState;
  hand: HandState | null;
  started: number;
}
export interface QuickSetup { level: Level; partnerLevel: Level; rules: Rules; room: number }
export interface Stats {
  matches: number; matchWins: number; hands: number; made: number; sets: number; setThem: number;
  nils: number; nilsMade: number; blindNils: number; blindMade: number; bags: number; penalties: number;
  streak: number; bestStreak: number; points: number; bestHand: number;
  byLevel: Record<Level, { p: number; w: number }>;
  modes: Record<string, number>;
}
export const freshStats = (): Stats => ({
  matches: 0, matchWins: 0, hands: 0, made: 0, sets: 0, setThem: 0, nils: 0, nilsMade: 0, blindNils: 0, blindMade: 0, bags: 0, penalties: 0,
  streak: 0, bestStreak: 0, points: 0, bestHand: 0, byLevel: { easy: { p: 0, w: 0 }, medium: { p: 0, w: 0 }, hard: { p: 0, w: 0 } }, modes: {},
});

export type Speed = "relaxed" | "normal" | "fast";
interface Data {
  table: number;
  cleared: number;
  current: Saved | null;
  quick: QuickSetup;
  stats: Stats;
  claimed: string[];
  backs: string[];
  back: string;
  hints: boolean;
  speed: Speed;
  oneTap: boolean;
  lowFirst: boolean;
}
interface Store extends Data {
  save: (s: Saved | null) => void;
  setQuick: (q: QuickSetup) => void;
  clearTable: (n: number) => void;
  record: (f: (s: Stats) => Stats) => void;
  claim: (id: string) => void;
  own: (id: string) => void;
  equip: (id: string) => void;
  set: (p: Partial<Pick<Data, "hints" | "speed" | "oneTap" | "lowFirst">>) => void;
}
const FRESH: Data = {
  table: 1, cleared: 0, current: null, quick: { level: "medium", partnerLevel: "medium", rules: { ...DEFAULT_RULES }, room: 0 }, stats: freshStats(), claimed: [],
  backs: ["crimson"], back: "crimson", hints: true, speed: "normal", oneTap: true, lowFirst: false,
};

export const useSpades = create<Store>()(
  persist(
    (set) => ({
      ...FRESH,
      save: (s) => set({ current: s }),
      setQuick: (quick) => set({ quick }),
      clearTable: (n) => set((s) => ({ cleared: Math.max(s.cleared, n), table: Math.max(s.table, n + 1) })),
      record: (f) => set((s) => ({ stats: f({ ...s.stats, byLevel: { easy: { ...s.stats.byLevel.easy }, medium: { ...s.stats.byLevel.medium }, hard: { ...s.stats.byLevel.hard } }, modes: { ...s.stats.modes } }) })),
      claim: (id) => set((s) => (s.claimed.includes(id) ? s : { claimed: [...s.claimed, id] })),
      own: (id) => set((s) => (s.backs.includes(id) ? s : { backs: [...s.backs, id] })),
      equip: (back) => set({ back }),
      set: (p) => set(p),
    }),
    {
      name: "momoblobs-spadesnight", version: 1, storage: createJSONStorage(() => localStorage),
      migrate: (old) => ({ ...FRESH, ...(old as Partial<Data>) }) as Store,
      merge: (p, cur) => { const o = (p ?? {}) as Partial<Data>; return { ...cur, ...o, stats: { ...freshStats(), ...(o.stats ?? {}) }, quick: { ...FRESH.quick, ...(o.quick ?? {}) } }; },
    },
  ),
);
export function useSpadesHydrated() {
  return useSyncExternalStore((cb) => useSpades.persist.onFinishHydration(cb), () => useSpades.persist.hasHydrated(), () => false);
}
