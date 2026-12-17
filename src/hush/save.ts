// Hushwater — progress on this device: the stage you're on (you come back to it next time), the best stage reached,
// the pearls banked for the skin shop and the skins you own, what you wear, your settings (look speed, sprint by
// pushing the stick all the way), the tips you've seen, a few totals, and how many times in a row the current stage
// has beaten you (after a couple, the Murk eases off a little).
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface HwSave {
  stage: number; best: number; pearls: number; skin: string; owned: string[];
  sens: number; autoSprint: boolean; tips: string[];
  plays: number; wins: number; bosses: number; hunts: number; caught: number; fails: number; failStage: number;
}
interface HwStore extends HwSave {
  cleared: (stage: number, pearls: number, kind: string) => void;
  failed: (stage: number, pearls: number) => void;
  buy: (id: string, cost: number) => boolean;
  wear: (id: string) => void;
  set: (o: Partial<Pick<HwSave, "sens" | "autoSprint">>) => void;
  sawTip: (t: string) => void;
  started: () => void;
  gotCaught: () => void;
}
const FRESH: HwSave = { stage: 1, best: 1, pearls: 0, skin: "drift", owned: ["drift"], sens: 1, autoSprint: true, tips: [], plays: 0, wins: 0, bosses: 0, hunts: 0, caught: 0, fails: 0, failStage: 0 };

export const useHushwater = create<HwStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      cleared: (stage, pearls, kind) => set((s) => ({
        stage: stage + 1, best: Math.max(s.best, stage + 1), pearls: s.pearls + pearls, wins: s.wins + 1,
        bosses: s.bosses + (kind === "deep" ? 1 : 0), hunts: s.hunts + (kind === "hunt" ? 1 : 0), fails: 0, failStage: 0,
      })),
      failed: (stage, pearls) => set((s) => ({ pearls: s.pearls + pearls, fails: s.failStage === stage ? s.fails + 1 : 1, failStage: stage })),
      buy: (id, cost) => {
        const s = get();
        if (s.owned.includes(id) || s.pearls < cost) return false;
        set({ pearls: s.pearls - cost, owned: [...s.owned, id], skin: id });
        return true;
      },
      wear: (id) => set((s) => (s.owned.includes(id) ? { skin: id } : s)),
      set: (o) => set(o),
      sawTip: (t) => set((s) => (s.tips.includes(t) ? s : { tips: [...s.tips, t].slice(-40) })),
      started: () => set((s) => ({ plays: s.plays + 1 })),
      gotCaught: () => set((s) => ({ caught: s.caught + 1 })),
    }),
    { name: "momoblobs-hushwater", version: 1, storage: createJSONStorage(() => localStorage), migrate: (old) => ({ ...FRESH, ...(old as Partial<HwSave>) }) as HwStore },
  ),
);
export function useHushwaterHydrated() {
  return useSyncExternalStore((cb) => useHushwater.persist.onFinishHydration(cb), () => useHushwater.persist.hasHydrated(), () => false);
}
/** the help for the stage you're on: 0 normally, growing each time it beats you after the first, up to 1.5 */
export function assistFor(stage: number): number {
  const s = useHushwater.getState();
  if (s.failStage !== stage) return 0;
  return Math.min(1.5, Math.max(0, (s.fails - 1) * 0.5));
}
