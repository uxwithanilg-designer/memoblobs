// Codefall Racer — progress on this device: the stage you are on (you come back to it next time), the best stage
// reached, the bits you've banked for the garage, which bikes you own and ride, the tips you've seen, a few totals,
// and how many times in a row the current stage beat you (after a few, the race gets a small assist), and the hearts
// you carry into the next stage.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface CfSave {
  stage: number; best: number; bits: number; owned: string[]; skin: string; tips: string[];
  plays: number; wins: number; takedowns: number; bosses: number; fails: number; failStage: number; music: boolean;
  hearts: number;
}
interface CfStore extends CfSave {
  cleared: (stage: number, bits: number, takedowns: number, boss: boolean) => void;
  failed: (stage: number, bits: number, takedowns: number) => void;
  buy: (id: string, cost: number) => boolean;
  ride: (id: string) => void;
  sawTip: (t: string) => void;
  started: () => void;
  setHearts: (n: number) => void;
}
const FRESH: CfSave = { stage: 1, best: 1, bits: 0, owned: ["arrow-cyan"], skin: "arrow-cyan", tips: [], plays: 0, wins: 0, takedowns: 0, bosses: 0, fails: 0, failStage: 0, music: true, hearts: 3 };

export const useCodefall = create<CfStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      cleared: (stage, bits, takedowns, boss) => set((s) => ({
        stage: stage + 1, best: Math.max(s.best, stage + 1), bits: s.bits + bits, wins: s.wins + 1,
        takedowns: s.takedowns + takedowns, bosses: s.bosses + (boss ? 1 : 0), fails: 0, failStage: 0,
      })),
      failed: (stage, bits, takedowns) => set((s) => ({
        bits: s.bits + Math.floor(bits / 2), takedowns: s.takedowns + takedowns,
        fails: s.failStage === stage ? s.fails + 1 : 1, failStage: stage,
      })),
      buy: (id, cost) => {
        const s = get();
        if (s.owned.includes(id) || s.bits < cost) return false;
        set({ bits: s.bits - cost, owned: [...s.owned, id], skin: id });
        return true;
      },
      ride: (id) => set((s) => (s.owned.includes(id) ? { skin: id } : s)),
      sawTip: (t) => set((s) => (s.tips.includes(t) ? s : { tips: [...s.tips, t].slice(-40) })),
      started: () => set((s) => ({ plays: s.plays + 1 })),
      setHearts: (n) => set({ hearts: Math.max(1, Math.min(5, Math.round(n))) }),
    }),
    { name: "momoblobs-codefall", version: 1, storage: createJSONStorage(() => localStorage), migrate: (old) => ({ ...FRESH, ...(old as Partial<CfSave>) }) as CfStore },
  ),
);
export function useCodefallHydrated() {
  return useSyncExternalStore((cb) => useCodefall.persist.onFinishHydration(cb), () => useCodefall.persist.hasHydrated(), () => false);
}
/** the assist for the stage you're on: 0 normally, up to 1 after it has beaten you a few times in a row */
export function assistFor(stage: number): number {
  const s = useCodefall.getState();
  if (s.failStage !== stage) return 0;
  return Math.min(1, Math.max(0, (s.fails - 1) * 0.34));
}
