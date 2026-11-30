// Blade Harvest progress on this device: the next stage, stars per stage, totals and booster charges (a level is never
// saved mid-way: leaving starts it again).
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export interface Game { stage: number }

export type Booster = "frost" | "shield";
export interface Current { stage: number; game: Game; revived: boolean }
interface HarvestSave {
  stage: number;
  stars: Record<number, number>;
  totalStars: number;
  sliced: number;
  current: Current | null;
  seenHelp: boolean;
  tips: string[];
  boosters: Record<Booster, number>;
}
interface HarvestStore extends HarvestSave {
  win: (stage: number, stars: number, sliced: number) => void;
  saveCurrent: (c: Current | null) => void;
  sawHelp: () => void;
  sawTip: (t: string) => void;
  useBooster: (b: Booster) => boolean;
  giveBooster: (b: Booster, n: number) => void;
}
const FRESH: HarvestSave = { stage: 1, stars: {}, totalStars: 0, sliced: 0, current: null, seenHelp: false, tips: [], boosters: { frost: 2, shield: 2 } };

export const useHarvest = create<HarvestStore>()(
  persist(
    (set) => ({
      ...FRESH,
      win: (stage, stars, sliced) => set((s) => {
        const prev = s.stars[stage] ?? 0;
        const st = { ...s.stars, [stage]: Math.max(prev, stars) };
        const keys = Object.keys(st).map(Number);
        if (keys.length > 400) keys.sort((a, b) => a - b).slice(0, keys.length - 400).forEach((k) => delete st[k]);
        return { stage: Math.max(s.stage, stage + 1), stars: st, totalStars: s.totalStars + Math.max(0, stars - prev), sliced: s.sliced + (prev ? 0 : sliced), current: null };
      }),
      saveCurrent: (c) => set({ current: c }),
      sawHelp: () => set({ seenHelp: true }),
      useBooster: (b) => { const s0 = useHarvest.getState(); if (s0.boosters[b] <= 0) return false; useHarvest.setState({ boosters: { ...s0.boosters, [b]: s0.boosters[b] - 1 } }); return true; },
      giveBooster: (b, n) => set((s) => ({ boosters: { ...s.boosters, [b]: Math.min(9, s.boosters[b] + n) } })),
      sawTip: (t) => set((s) => (s.tips.includes(t) ? s : { tips: [...s.tips, t] })),
    }),
    { name: "momoblobs-bladeharvest", version: 1, storage: createJSONStorage(() => localStorage), migrate: (old) => ({ ...FRESH, ...(old as Partial<HarvestSave>) }) as HarvestStore },
  ),
);
export function useHarvestHydrated() {
  return useSyncExternalStore((cb) => useHarvest.persist.onFinishHydration(cb), () => useHarvest.persist.hasHydrated(), () => false);
}
