// Blockbound — progress on this device: the stage you are on (you come back to it next time), the best stage reached,
// your hearts (they carry from stage to stage), the coins you've banked for the skin shop, the skins you own and wear,
// the tips you've seen, a few totals, and how many times in a row the current stage beat you (after a few, it goes a
// little easier on you: slower spinners and rivals, longer blinks, slower lava).
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface BdSave {
  stage: number; best: number; hearts: number; coins: number; owned: string[]; skin: string; tips: string[];
  plays: number; wins: number; bosses: number; stars: number; fails: number; failStage: number;
}
interface BdStore extends BdSave {
  cleared: (stage: number, coins: number, hearts: number, boss: boolean, stars: number) => void;
  failed: (stage: number, coins: number) => void;
  buy: (id: string, cost: number) => boolean;
  wear: (id: string) => void;
  sawTip: (t: string) => void;
  started: () => void;
}
const FRESH: BdSave = { stage: 1, best: 1, hearts: 3, coins: 0, owned: ["kubo"], skin: "kubo", tips: [], plays: 0, wins: 0, bosses: 0, stars: 0, fails: 0, failStage: 0 };

export const useBlockbound = create<BdStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      cleared: (stage, coins, hearts, boss, stars) => set((s) => ({
        stage: stage + 1, best: Math.max(s.best, stage + 1), coins: s.coins + coins, hearts: Math.max(1, Math.min(5, hearts)),
        wins: s.wins + 1, bosses: s.bosses + (boss ? 1 : 0), stars: s.stars + stars, fails: 0, failStage: 0,
      })),
      // out of hearts: the stage starts over with three (you keep half the coins you'd picked up)
      failed: (stage, coins) => set((s) => ({
        coins: s.coins + Math.floor(coins / 2), hearts: 3,
        fails: s.failStage === stage ? s.fails + 1 : 1, failStage: stage,
      })),
      buy: (id, cost) => {
        const s = get();
        if (s.owned.includes(id) || s.coins < cost) return false;
        set({ coins: s.coins - cost, owned: [...s.owned, id], skin: id });
        return true;
      },
      wear: (id) => set((s) => (s.owned.includes(id) ? { skin: id } : s)),
      sawTip: (t) => set((s) => (s.tips.includes(t) ? s : { tips: [...s.tips, t].slice(-40) })),
      started: () => set((s) => ({ plays: s.plays + 1 })),
    }),
    { name: "momoblobs-blockbound", version: 1, storage: createJSONStorage(() => localStorage), migrate: (old) => ({ ...FRESH, ...(old as Partial<BdSave>) }) as BdStore },
  ),
);
export function useBlockboundHydrated() {
  return useSyncExternalStore((cb) => useBlockbound.persist.onFinishHydration(cb), () => useBlockbound.persist.hasHydrated(), () => false);
}
/** the assist for the stage you're on: 0 normally, growing after it has beaten you twice in a row, full after five */
export function assistFor(stage: number): number {
  const s = useBlockbound.getState();
  if (s.failStage !== stage) return 0;
  return s.fails >= 5 ? 1 : Math.min(1, Math.max(0, (s.fails - 1) * 0.3));
}
