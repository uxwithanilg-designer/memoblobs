// Wobble Wheels progress on this device: the next stage, stars and best times per stage, the coin bank, the car skins
// owned and the one in use.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface WobbleSave { stage: number; stars: Record<number, number>; best: Record<number, number>; totalStars: number; bank: number; owned: string[]; skin: string; seenHelp: boolean; tips: string[] }
interface WobbleStore extends WobbleSave {
  win: (stage: number, stars: number, time: number, coins: number) => void;
  buy: (id: string, price: number) => boolean;
  equip: (id: string) => void;
  sawHelp: () => void;
  sawTip: (t: string) => void;
}
const FRESH: WobbleSave = { stage: 1, stars: {}, best: {}, totalStars: 0, bank: 0, owned: ["cherry"], skin: "cherry", seenHelp: false, tips: [] };
export const useWobble = create<WobbleStore>()(
  persist(
    (set) => ({
      ...FRESH,
      win: (stage, stars, time, coins) => set((s) => {
        const prev = s.stars[stage] ?? 0, st = { ...s.stars, [stage]: Math.max(prev, stars) }, best = { ...s.best, [stage]: Math.min(s.best[stage] ?? Infinity, time) };
        const keys = Object.keys(st).map(Number);
        if (keys.length > 400) keys.sort((a, b) => a - b).slice(0, keys.length - 400).forEach((k) => { delete st[k]; delete best[k]; });
        return { stage: Math.max(s.stage, stage + 1), stars: st, best, totalStars: s.totalStars + Math.max(0, stars - prev), bank: s.bank + coins };
      }),
      buy: (id, price) => { const s = useWobble.getState(); if (s.owned.includes(id) || s.bank < price) return false; useWobble.setState({ bank: s.bank - price, owned: [...s.owned, id], skin: id }); return true; },
      equip: (id) => set((s) => (s.owned.includes(id) ? { skin: id } : s)),
      sawHelp: () => set({ seenHelp: true }),
      sawTip: (t) => set((s) => (s.tips.includes(t) ? s : { tips: [...s.tips, t] })),
    }),
    { name: "momoblobs-wobblewheels", version: 1, storage: createJSONStorage(() => localStorage), migrate: (old) => ({ ...FRESH, ...(old as Partial<WobbleSave>) }) as WobbleStore },
  ),
);
export function useWobbleHydrated() { return useSyncExternalStore((cb) => useWobble.persist.onFinishHydration(cb), () => useWobble.persist.hasHydrated(), () => false); }
