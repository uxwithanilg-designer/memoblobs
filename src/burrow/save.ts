// Burrow Worms — progress on this device: the stage you are on (you come back to it next time), the best stage
// reached, the chosen worm, which tips you've seen and a few totals. Coins go to the site-wide wallet.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { HEROES } from "./heroes";

interface BurrowSave { stage: number; best: number; hero: number; tips: string[]; plays: number; kills: number; bosses: number }
interface BurrowStore extends BurrowSave {
  cleared: (stage: number, kills: number, boss: boolean) => void;
  setHero: (i: number) => void;
  sawTip: (t: string) => void;
  started: () => void;
}
const FRESH: BurrowSave = { stage: 1, best: 1, hero: 0, tips: [], plays: 0, kills: 0, bosses: 0 };

export const useBurrow = create<BurrowStore>()(
  persist(
    (set) => ({
      ...FRESH,
      cleared: (stage, kills, boss) => set((s) => ({ stage: stage + 1, best: Math.max(s.best, stage + 1), kills: s.kills + kills, bosses: s.bosses + (boss ? 1 : 0) })),
      setHero: (i) => set({ hero: Math.max(0, Math.min(HEROES.length - 1, i)) }),
      sawTip: (t) => set((s) => (s.tips.includes(t) ? s : { tips: [...s.tips, t].slice(-40) })),
      started: () => set((s) => ({ plays: s.plays + 1 })),
    }),
    { name: "momoblobs-burrowworms", version: 1, storage: createJSONStorage(() => localStorage), migrate: (old) => ({ ...FRESH, ...(old as Partial<BurrowSave>) }) as BurrowStore },
  ),
);
export function useBurrowHydrated() {
  return useSyncExternalStore((cb) => useBurrow.persist.onFinishHydration(cb), () => useBurrow.persist.hasHydrated(), () => false);
}
/** has this worm joined the team yet (by the best stage reached) */
export const heroOpen = (i: number, best: number) => HEROES[i].unlock <= best;
