// Chop Hop progress on this device: the next stage, stars per stage, totals, the coin bank (knives are bought with it),
// the knives owned and the one in hand.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface ChopSave {
  stage: number;
  stars: Record<number, number>;
  totalStars: number;
  sliced: number;
  bank: number;
  best: number;
  owned: string[];
  skin: string;
  seenHelp: boolean;
  tips: string[];
}
interface ChopStore extends ChopSave {
  win: (stage: number, stars: number, sliced: number, coins: number) => void;
  bankCoins: (n: number) => void;
  buy: (id: string, price: number) => boolean;
  equip: (id: string) => void;
  sawHelp: () => void;
  sawTip: (t: string) => void;
}
const FRESH: ChopSave = { stage: 1, stars: {}, totalStars: 0, sliced: 0, bank: 0, best: 0, owned: ["kitchen"], skin: "kitchen", seenHelp: false, tips: [] };

export const useChop = create<ChopStore>()(
  persist(
    (set) => ({
      ...FRESH,
      win: (stage, stars, sliced, coins) => set((s) => {
        const prev = s.stars[stage] ?? 0;
        const st = { ...s.stars, [stage]: Math.max(prev, stars) };
        const keys = Object.keys(st).map(Number);
        if (keys.length > 400) keys.sort((a, b) => a - b).slice(0, keys.length - 400).forEach((k) => delete st[k]);
        return { stage: Math.max(s.stage, stage + 1), stars: st, totalStars: s.totalStars + Math.max(0, stars - prev), sliced: s.sliced + sliced, bank: s.bank + coins, best: Math.max(s.best, coins) };
      }),
      bankCoins: (n) => set((s) => ({ bank: s.bank + Math.max(0, Math.round(n)) })),
      buy: (id, price) => { const s = useChop.getState(); if (s.owned.includes(id) || s.bank < price) return false; useChop.setState({ bank: s.bank - price, owned: [...s.owned, id], skin: id }); return true; },
      equip: (id) => set((s) => (s.owned.includes(id) ? { skin: id } : s)),
      sawHelp: () => set({ seenHelp: true }),
      sawTip: (t) => set((s) => (s.tips.includes(t) ? s : { tips: [...s.tips, t] })),
    }),
    { name: "momoblobs-chophop", version: 1, storage: createJSONStorage(() => localStorage), migrate: (old) => ({ ...FRESH, ...(old as Partial<ChopSave>) }) as ChopStore },
  ),
);
export function useChopHydrated() {
  return useSyncExternalStore((cb) => useChop.persist.onFinishHydration(cb), () => useChop.persist.hasHydrated(), () => false);
}
