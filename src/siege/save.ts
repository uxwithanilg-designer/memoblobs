// Bubble Siege progress on this device: the next stage, stars per stage, totals and the Blast charges.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface SiegeSave { stage: number; stars: Record<number, number>; totalStars: number; popped: number; blasts: number; seenHelp: boolean; tips: string[] }
interface SiegeStore extends SiegeSave {
  win: (stage: number, stars: number, popped: number) => void;
  useBlast: () => boolean;
  giveBlast: (n: number) => void;
  sawHelp: () => void;
  sawTip: (t: string) => void;
}
const FRESH: SiegeSave = { stage: 1, stars: {}, totalStars: 0, popped: 0, blasts: 2, seenHelp: false, tips: [] };
export const useSiege = create<SiegeStore>()(
  persist(
    (set) => ({
      ...FRESH,
      win: (stage, stars, popped) => set((s) => {
        const prev = s.stars[stage] ?? 0, st = { ...s.stars, [stage]: Math.max(prev, stars) };
        const keys = Object.keys(st).map(Number);
        if (keys.length > 400) keys.sort((a, b) => a - b).slice(0, keys.length - 400).forEach((k) => delete st[k]);
        return { stage: Math.max(s.stage, stage + 1), stars: st, totalStars: s.totalStars + Math.max(0, stars - prev), popped: s.popped + popped };
      }),
      useBlast: () => { const s = useSiege.getState(); if (s.blasts <= 0) return false; useSiege.setState({ blasts: s.blasts - 1 }); return true; },
      giveBlast: (n) => set((s) => ({ blasts: Math.min(9, s.blasts + n) })),
      sawHelp: () => set({ seenHelp: true }),
      sawTip: (t) => set((s) => (s.tips.includes(t) ? s : { tips: [...s.tips, t] })),
    }),
    { name: "momoblobs-bubblesiege", version: 1, storage: createJSONStorage(() => localStorage), migrate: (old) => ({ ...FRESH, ...(old as Partial<SiegeSave>) }) as SiegeStore },
  ),
);
export function useSiegeHydrated() { return useSyncExternalStore((cb) => useSiege.persist.onFinishHydration(cb), () => useSiege.persist.hasHydrated(), () => false); }
