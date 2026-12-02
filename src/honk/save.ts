// Honk Out — progress on this device: the stage you are on (you come back to it next time), the best stage reached,
// which goal tips you've seen and a few totals. Coins go to the site-wide wallet.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface HonkSave { stage: number; best: number; tips: string[]; plays: number; cars: number; riders: number; bosses: number }
interface HonkStore extends HonkSave {
  cleared: (stage: number, cars: number, riders: number, boss: boolean) => void;
  sawTip: (t: string) => void;
  started: () => void;
}
const FRESH: HonkSave = { stage: 1, best: 1, tips: [], plays: 0, cars: 0, riders: 0, bosses: 0 };

export const useHonk = create<HonkStore>()(
  persist(
    (set) => ({
      ...FRESH,
      cleared: (stage, cars, riders, boss) => set((s) => ({ stage: stage + 1, best: Math.max(s.best, stage + 1), cars: s.cars + cars, riders: s.riders + riders, bosses: s.bosses + (boss ? 1 : 0) })),
      sawTip: (t) => set((s) => (s.tips.includes(t) ? s : { tips: [...s.tips, t].slice(-40) })),
      started: () => set((s) => ({ plays: s.plays + 1 })),
    }),
    { name: "momoblobs-honkout", version: 1, storage: createJSONStorage(() => localStorage), migrate: (old) => ({ ...FRESH, ...(old as Partial<HonkSave>) }) as HonkStore },
  ),
);
export function useHonkHydrated() {
  return useSyncExternalStore((cb) => useHonk.persist.onFinishHydration(cb), () => useHonk.persist.hasHydrated(), () => false);
}
