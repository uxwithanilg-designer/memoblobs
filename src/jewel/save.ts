// Starjewel Blocks progress on this device: the next stage, stars and best scores per stage, the gem bank (spent on
// boosters), the boosters held, and the first-time help.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type Booster = "hammer" | "shuffle" | "extra";
interface JewelSave { stage: number; stars: Record<number, number>; best: Record<number, number>; totalStars: number; gems: number; boosters: Record<Booster, number>; seenHelp: boolean }
interface JewelStore extends JewelSave {
  win: (stage: number, stars: number, score: number, gems: number) => void;
  spend: (n: number) => boolean;
  useBooster: (k: Booster) => boolean;
  addBooster: (k: Booster, n: number) => void;
  sawHelp: () => void;
}
const FRESH: JewelSave = { stage: 1, stars: {}, best: {}, totalStars: 0, gems: 0, boosters: { hammer: 3, shuffle: 3, extra: 1 }, seenHelp: false };
export const useJewel = create<JewelStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      win: (stage, stars, score, gems) => set((s) => {
        const prev = s.stars[stage] ?? 0, st = { ...s.stars, [stage]: Math.max(prev, stars) }, best = { ...s.best, [stage]: Math.max(s.best[stage] ?? 0, score) };
        const keys = Object.keys(st).map(Number);
        if (keys.length > 400) keys.sort((a, b) => a - b).slice(0, keys.length - 400).forEach((k) => { delete st[k]; delete best[k]; });
        return { stage: Math.max(s.stage, stage + 1), stars: st, best, totalStars: s.totalStars + Math.max(0, stars - prev), gems: s.gems + gems };
      }),
      spend: (n) => { if (get().gems < n) return false; set({ gems: get().gems - n }); return true; },
      useBooster: (k) => { const b = get().boosters; if ((b[k] ?? 0) <= 0) return false; set({ boosters: { ...b, [k]: b[k] - 1 } }); return true; },
      addBooster: (k, n) => set((s) => ({ boosters: { ...s.boosters, [k]: (s.boosters[k] ?? 0) + n } })),
      sawHelp: () => set({ seenHelp: true }),
    }),
    { name: "momoblobs-starjewel", version: 1, storage: createJSONStorage(() => localStorage), migrate: (old) => ({ ...FRESH, ...(old as Partial<JewelSave>) }) as JewelStore },
  ),
);
export function useJewelHydrated() { return useSyncExternalStore((cb) => useJewel.persist.onFinishHydration(cb), () => useJewel.persist.hasHydrated(), () => false); }
