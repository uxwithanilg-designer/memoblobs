// Skydart — progress on this device: the stage you are on (you come back to it next time), the best stage reached,
// the glints you've banked for the hangar, the planes you own and fly, the tips you've seen, a few totals and how
// many times in a row the current stage beat you (after a few, the course opens up a little).
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface SdSave {
  stage: number; best: number; glints: number; owned: string[]; plane: string; tips: string[];
  plays: number; wins: number; bosses: number; rings: number; fails: number; failStage: number;
}
interface SdStore extends SdSave {
  cleared: (stage: number, glints: number, rings: number, boss: boolean) => void;
  failed: (stage: number, glints: number) => void;
  buy: (id: string, cost: number) => boolean;
  fly: (id: string) => void;
  sawTip: (t: string) => void;
  started: () => void;
}
const FRESH: SdSave = { stage: 1, best: 1, glints: 0, owned: ["dart"], plane: "dart", tips: [], plays: 0, wins: 0, bosses: 0, rings: 0, fails: 0, failStage: 0 };

export const useSkydart = create<SdStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      cleared: (stage, glints, rings, boss) => set((s) => ({
        stage: stage + 1, best: Math.max(s.best, stage + 1), glints: s.glints + glints, wins: s.wins + 1,
        rings: s.rings + rings, bosses: s.bosses + (boss ? 1 : 0), fails: 0, failStage: 0,
      })),
      failed: (stage, glints) => set((s) => ({
        glints: s.glints + Math.floor(glints / 2),
        fails: s.failStage === stage ? s.fails + 1 : 1, failStage: stage,
      })),
      buy: (id, cost) => {
        const s = get();
        if (s.owned.includes(id) || s.glints < cost) return false;
        set({ glints: s.glints - cost, owned: [...s.owned, id], plane: id });
        return true;
      },
      fly: (id) => set((s) => (s.owned.includes(id) ? { plane: id } : s)),
      sawTip: (t) => set((s) => (s.tips.includes(t) ? s : { tips: [...s.tips, t].slice(-40) })),
      started: () => set((s) => ({ plays: s.plays + 1 })),
    }),
    { name: "momoblobs-skydart", version: 1, storage: createJSONStorage(() => localStorage), migrate: (old) => ({ ...FRESH, ...(old as Partial<SdSave>) }) as SdStore },
  ),
);
export function useSkydartHydrated() {
  return useSyncExternalStore((cb) => useSkydart.persist.onFinishHydration(cb), () => useSkydart.persist.hasHydrated(), () => false);
}
/** the assist for the stage you're on: 0 normally, up to 1 after it has beaten you a few times in a row */
export function assistFor(stage: number): number {
  const s = useSkydart.getState();
  if (s.failStage !== stage) return 0;
  return Math.min(1, Math.max(0, (s.fails - 1) * 0.34));
}
