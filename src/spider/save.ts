// Silkweb Spider Solitaire progress on this device: the next level, the game in progress (with its recent undo
// history, so closing the tab loses nothing), quick-game settings, stats per mode, claimed challenges, card backs and
// table preferences. Coins are the site-wide MOMOBLOBS coins (useProfile).
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { DEFAULT_RULES, type Game, type Rules } from "./rules";

export interface Track { undos: number; hints: number; seconds: number }
export interface SavedGame {
  kind: "level" | "quick" | "daily";
  level: number;
  day: string;
  game: Game;
  /** the deal as it started (for "Restart this deal") */
  start: Game;
  /** the most recent positions, for Undo after a reload */
  history: Game[];
  track: Track;
  par: number | null;
}
export interface ModeStats { played: number; won: number; bestScore: number; fewestMoves: number; bestTime: number; streak: number; bestStreak: number; runs: number }
export const freshMode = (): ModeStats => ({ played: 0, won: 0, bestScore: 0, fewestMoves: 0, bestTime: 0, streak: 0, bestStreak: 0, runs: 0 });

interface Data {
  level: number;
  cleared: number;
  current: SavedGame | null;
  quick: Rules;
  winnable: boolean;
  stats: Record<string, ModeStats>;
  daily: Record<string, boolean>;
  claimed: string[];
  backs: string[];
  back: string;
  highlight: boolean;
  autoTap: boolean;
  timer: boolean;
}
interface Store extends Data {
  save: (s: SavedGame | null) => void;
  setQuick: (r: Rules) => void;
  setWinnable: (b: boolean) => void;
  clearLevel: (n: number) => void;
  record: (mode: string, f: (s: ModeStats) => ModeStats) => void;
  wonDaily: (day: string) => void;
  claim: (id: string) => void;
  own: (id: string) => void;
  equip: (id: string) => void;
  set: (p: Partial<Pick<Data, "highlight" | "autoTap" | "timer">>) => void;
}
const FRESH: Data = {
  level: 1, cleared: 0, current: null, quick: { ...DEFAULT_RULES }, winnable: true, stats: {}, daily: {}, claimed: [],
  backs: ["web"], back: "web", highlight: true, autoTap: true, timer: true,
};

export const useSpider = create<Store>()(
  persist(
    (set) => ({
      ...FRESH,
      save: (s) => set({ current: s }),
      setQuick: (quick) => set({ quick }),
      setWinnable: (winnable) => set({ winnable }),
      clearLevel: (n) => set((s) => ({ cleared: Math.max(s.cleared, n), level: Math.max(s.level, n + 1) })),
      record: (mode, f) => set((s) => ({ stats: { ...s.stats, [mode]: f({ ...freshMode(), ...(s.stats[mode] ?? {}) }) } })),
      wonDaily: (day) => set((s) => ({ daily: { ...s.daily, [day]: true } })),
      claim: (id) => set((s) => (s.claimed.includes(id) ? s : { claimed: [...s.claimed, id] })),
      own: (id) => set((s) => (s.backs.includes(id) ? s : { backs: [...s.backs, id] })),
      equip: (back) => set({ back }),
      set: (p) => set(p),
    }),
    {
      name: "momoblobs-silkwebspider", version: 1, storage: createJSONStorage(() => localStorage),
      migrate: (old) => ({ ...FRESH, ...(old as Partial<Data>) }) as Store,
      // keep the saved undo history small
      partialize: (s) => ({ ...s, current: s.current ? { ...s.current, history: s.current.history.slice(-60) } : null }),
    },
  ),
);
export function useSpiderHydrated() {
  return useSyncExternalStore((cb) => useSpider.persist.onFinishHydration(cb), () => useSpider.persist.hasHydrated(), () => false);
}
