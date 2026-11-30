// Runaway Toy Express progress on this device: the stage and the leg you're on (saved at the start of every leg, so
// leave mid-stage and you come back to the same leg), coins, lives, golden tickets, the outfits you own and the one
// you wear, the power-up upgrades, whether you've seen the controls, and a few totals.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { OUTFITS } from "./art/hero";
import type { PowerId } from "./game";

export const START_LIVES = 3, MAX_LIVES = 5, MAX_UP = 5;
export const upCost = (lv: number) => Math.round((600 * Math.pow(lv + 1, 1.7)) / 50) * 50;

interface ExpressSave {
  stage: number; leg: number; coins: number; lives: number; tickets: number;
  outfits: string[]; outfit: string; upgrades: Record<PowerId, number>;
  tutorial: boolean; stages: number; legs: number; best: number;
}
interface ExpressStore extends ExpressSave {
  setCoins: (n: number) => void;
  setLives: (n: number) => void;
  checkpoint: (stage: number, leg: number, tickets: number) => void;
  buyOutfit: (id: string) => boolean;
  wear: (id: string) => void;
  upgrade: (id: PowerId) => boolean;
  sawTutorial: () => void;
}
const FRESH: ExpressSave = {
  stage: 1, leg: 0, coins: 0, lives: START_LIVES, tickets: 0, outfits: ["classic"], outfit: "classic",
  upgrades: { magnet: 0, shield: 0, boots: 0, double: 0, turbo: 0 }, tutorial: false, stages: 0, legs: 0, best: 1,
};

export const useExpress = create<ExpressStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      setLives: (n) => set({ lives: Math.max(1, Math.min(MAX_LIVES, n)) }),
      checkpoint: (stage, leg, tickets) => set((s) => ({
        stage, leg, tickets: s.tickets + tickets,
        stages: stage > s.stage ? s.stages + (stage - s.stage) : s.stages,
        legs: s.legs + (stage !== s.stage || leg !== s.leg ? 1 : 0),
        best: Math.max(s.best, stage),
      })),
      buyOutfit: (id) => {
        const s = get(), o = OUTFITS.find((x) => x.id === id);
        if (!o || s.outfits.includes(id) || s.coins < o.price) return false;
        set({ coins: s.coins - o.price, outfits: [...s.outfits, id], outfit: id });
        return true;
      },
      wear: (id) => { if (get().outfits.includes(id)) set({ outfit: id }); },
      upgrade: (id) => {
        const s = get(), lv = s.upgrades[id] ?? 0, cost = upCost(lv);
        if (lv >= MAX_UP || s.coins < cost) return false;
        set({ coins: s.coins - cost, upgrades: { ...s.upgrades, [id]: lv + 1 } });
        return true;
      },
      sawTutorial: () => set({ tutorial: true }),
    }),
    { name: "momoblobs-toyexpress", version: 1, storage: createJSONStorage(() => localStorage) },
  ),
);
export function useExpressHydrated() {
  return useSyncExternalStore((cb) => useExpress.persist.onFinishHydration(cb), () => useExpress.persist.hasHydrated(), () => false);
}
