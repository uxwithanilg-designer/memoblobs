// Rustbowl Derby — progress on this device: the stage you are on (you come back to it next time), the best stage
// reached, the scrap cash you've banked for the garage, the cars you own and drive, the tips you've seen, a few totals
// and how many times in a row the current stage beat you (after a few, the rivals ease off a little).
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface RbSave {
  stage: number; best: number; cash: number; owned: string[]; car: string; tips: string[];
  plays: number; wins: number; takedowns: number; bosses: number; fails: number; failStage: number;
}
interface RbStore extends RbSave {
  cleared: (stage: number, cash: number, takedowns: number, boss: boolean) => void;
  failed: (stage: number, cash: number) => void;
  buy: (id: string, cost: number) => boolean;
  drive: (id: string) => void;
  sawTip: (t: string) => void;
  started: () => void;
}
const FRESH: RbSave = { stage: 1, best: 1, cash: 0, owned: ["rustbucket"], car: "rustbucket", tips: [], plays: 0, wins: 0, takedowns: 0, bosses: 0, fails: 0, failStage: 0 };

export const useRustbowl = create<RbStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      cleared: (stage, cash, takedowns, boss) => set((s) => ({
        stage: stage + 1, best: Math.max(s.best, stage + 1), cash: s.cash + cash, wins: s.wins + 1,
        takedowns: s.takedowns + takedowns, bosses: s.bosses + (boss ? 1 : 0), fails: 0, failStage: 0,
      })),
      failed: (stage, cash) => set((s) => ({
        cash: s.cash + Math.floor(cash / 2),
        fails: s.failStage === stage ? s.fails + 1 : 1, failStage: stage,
      })),
      buy: (id, cost) => {
        const s = get();
        if (s.owned.includes(id) || s.cash < cost) return false;
        set({ cash: s.cash - cost, owned: [...s.owned, id], car: id });
        return true;
      },
      drive: (id) => set((s) => (s.owned.includes(id) ? { car: id } : s)),
      sawTip: (t) => set((s) => (s.tips.includes(t) ? s : { tips: [...s.tips, t].slice(-40) })),
      started: () => set((s) => ({ plays: s.plays + 1 })),
    }),
    { name: "momoblobs-rustbowl", version: 1, storage: createJSONStorage(() => localStorage), migrate: (old) => ({ ...FRESH, ...(old as Partial<RbSave>) }) as RbStore },
  ),
);
export function useRustbowlHydrated() {
  return useSyncExternalStore((cb) => useRustbowl.persist.onFinishHydration(cb), () => useRustbowl.persist.hasHydrated(), () => false);
}
/** the assist for the stage you're on: 0 normally, up to 1 after it has beaten you a few times in a row */
export function assistFor(stage: number): number {
  const s = useRustbowl.getState();
  if (s.failStage !== stage) return 0;
  return Math.min(1, Math.max(0, (s.fails - 1) * 0.34));
}
