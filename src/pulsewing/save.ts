// Pulsewing GP — progress on this device: the stage you are on (you come back to it next time), the best stage
// reached, the credits you've banked for the garage, the ships you own and fly, the tips you've seen, a few totals,
// how many times in a row the current stage beat you (after a few, the race eases off a little) and the hull bars you
// carry into the next stage.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface PwSave {
  stage: number; best: number; credits: number; owned: string[]; skin: string; tips: string[];
  plays: number; wins: number; knocks: number; perfects: number; titans: number; fails: number; failStage: number;
  hull: number;
}
interface PwStore extends PwSave {
  cleared: (stage: number, credits: number, knocks: number, perfects: number, titan: boolean) => void;
  failed: (stage: number, credits: number) => void;
  buy: (id: string, cost: number) => boolean;
  fly: (id: string) => void;
  sawTip: (t: string) => void;
  started: () => void;
  setHull: (n: number) => void;
}
const FRESH: PwSave = { stage: 1, best: 1, credits: 0, owned: ["falcon-cyan"], skin: "falcon-cyan", tips: [], plays: 0, wins: 0, knocks: 0, perfects: 0, titans: 0, fails: 0, failStage: 0, hull: 3 };

export const usePulsewing = create<PwStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      cleared: (stage, credits, knocks, perfects, titan) => set((s) => ({
        stage: stage + 1, best: Math.max(s.best, stage + 1), credits: s.credits + credits, wins: s.wins + 1,
        knocks: s.knocks + knocks, perfects: s.perfects + perfects, titans: s.titans + (titan ? 1 : 0), fails: 0, failStage: 0,
      })),
      failed: (stage, credits) => set((s) => ({
        credits: s.credits + Math.floor(credits / 2),
        fails: s.failStage === stage ? s.fails + 1 : 1, failStage: stage,
      })),
      buy: (id, cost) => {
        const s = get();
        if (s.owned.includes(id) || s.credits < cost) return false;
        set({ credits: s.credits - cost, owned: [...s.owned, id], skin: id });
        return true;
      },
      fly: (id) => set((s) => (s.owned.includes(id) ? { skin: id } : s)),
      sawTip: (t) => set((s) => (s.tips.includes(t) ? s : { tips: [...s.tips, t].slice(-40) })),
      started: () => set((s) => ({ plays: s.plays + 1 })),
      setHull: (n) => set({ hull: Math.max(1, Math.min(5, Math.round(n))) }),
    }),
    { name: "momoblobs-pulsewing", version: 1, storage: createJSONStorage(() => localStorage), migrate: (old) => ({ ...FRESH, ...(old as Partial<PwSave>) }) as PwStore },
  ),
);
export function usePulsewingHydrated() {
  return useSyncExternalStore((cb) => usePulsewing.persist.onFinishHydration(cb), () => usePulsewing.persist.hasHydrated(), () => false);
}
/** the assist for the stage you're on: 0 normally, up to 1 after it has beaten you a few times in a row */
export function assistFor(stage: number): number {
  const s = usePulsewing.getState();
  if (s.failStage !== stage) return 0;
  return Math.min(1, Math.max(0, (s.fails - 1) * 0.34));
}
