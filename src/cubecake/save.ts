// Cubecake Merge progress on this device: the stage you're on and the tray exactly as you left it (leave in the
// middle of a stage and come back to the same candies, orders and sugar), coins, boosters, a few shop totals and the
// play settings.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type Booster = "whisk" | "spoon" | "sugar";
export const BOOSTERS: { id: Booster; icon: string; name: string; text: string; price: number }[] = [
  { id: "whisk", icon: "✨", name: "Magic Whisk", text: "Tap a candy to bake it one tier up.", price: 300 },
  { id: "spoon", icon: "🥄", name: "Big Spoon", text: "Scoop away a candy, sour blob, ice or gift box.", price: 250 },
  { id: "sugar", icon: "🍯", name: "+10 Sugar", text: "Ten more drops from the gumball machine.", price: 400 },
];
interface CubeSave {
  stage: number; snap: unknown; snapStage: number; sugarMax: number; coins: number; boosters: Record<Booster, number>;
  best: number; served: number; bosses: number; topTier: number;
  seenHelp: boolean; cine: boolean;
}
interface CubeStore extends CubeSave {
  setCoins: (n: number) => void;
  saveTray: (stage: number, snap: unknown, sugarMax: number) => void;
  clearStage: (stage: number, boss: boolean, coins: number) => void;
  addServed: () => void; setTop: (t: number) => void;
  useBooster: (b: Booster) => boolean;
  buyBooster: (b: Booster) => boolean;
  sawHelp: () => void; setCine: (on: boolean) => void;
  goStage: (n: number) => void;
}
const FRESH: CubeSave = {
  stage: 1, snap: null, snapStage: 0, sugarMax: 0, coins: 0, boosters: { whisk: 2, spoon: 2, sugar: 1 }, best: 0, served: 0, bosses: 0, topTier: 0,
  seenHelp: false, cine: true,
};

export const useCube = create<CubeStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      saveTray: (stage, snap, sugarMax) => set((s) => (stage === s.stage ? { snap, snapStage: stage, sugarMax } : {})),
      clearStage: (stage, boss, coins) => set((s) => {
        const next = Math.max(s.stage, stage + 1);
        // every fifth stage (a boss) tops the boosters up a little
        const gift = boss;
        return {
          stage: next, snap: null, snapStage: 0, coins: s.coins + coins, best: Math.max(s.best, stage), bosses: s.bosses + (boss ? 1 : 0),
          boosters: gift ? { ...s.boosters, whisk: s.boosters.whisk + 1, spoon: s.boosters.spoon + 1 } : s.boosters,
        };
      }),
      addServed: () => set((s) => ({ served: s.served + 1 })),
      setTop: (t) => set((s) => (t > s.topTier ? { topTier: t } : {})),
      useBooster: (b) => { const s = get(); if (s.boosters[b] <= 0) return false; set({ boosters: { ...s.boosters, [b]: s.boosters[b] - 1 } }); return true; },
      buyBooster: (b) => {
        const s = get(), it = BOOSTERS.find((x) => x.id === b)!;
        if (s.coins < it.price) return false;
        set({ coins: s.coins - it.price, boosters: { ...s.boosters, [b]: s.boosters[b] + 1 } });
        return true;
      },
      sawHelp: () => set({ seenHelp: true }),
      setCine: (on) => set({ cine: on }),
      goStage: (n) => set((s) => (n >= 1 && n <= Math.max(s.stage, s.best + 1) ? { stage: n, snap: null, snapStage: 0 } : {})),
    }),
    {
      name: "momoblobs-cubecake", version: 1, storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        stage: s.stage, snap: s.snap, snapStage: s.snapStage, sugarMax: s.sugarMax, coins: s.coins, boosters: s.boosters, best: s.best,
        served: s.served, bosses: s.bosses, topTier: s.topTier, seenHelp: s.seenHelp, cine: s.cine,
      }),
    },
  ),
);
export function useCubeHydrated() {
  return useSyncExternalStore((cb) => useCube.persist.onFinishHydration(cb), () => useCube.persist.hasHydrated(), () => false);
}
