// Gloamwick Manor — progress on this device: the stage you are on (you come back to it next time), the best stage
// reached, your hearts (they carry from floor to floor), the moon shards you've banked for the lantern shop, the
// lanterns you own and carry, the tips you've seen, a few totals and how many times in a row the current stage beat
// you (after a few, the house goes a little easier on you).
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface GmSave {
  stage: number; best: number; hearts: number; shards: number; owned: string[]; light: string; tips: string[];
  plays: number; wins: number; bosses: number; caught: number; fails: number; failStage: number;
}
interface GmStore extends GmSave {
  cleared: (stage: number, shards: number, hearts: number, boss: boolean, caught: number) => void;
  failed: (stage: number, shards: number, caught: number) => void;
  buy: (id: string, cost: number) => boolean;
  carry: (id: string) => void;
  sawTip: (t: string) => void;
  started: () => void;
}
const FRESH: GmSave = { stage: 1, best: 1, hearts: 3, shards: 0, owned: ["oil"], light: "oil", tips: [], plays: 0, wins: 0, bosses: 0, caught: 0, fails: 0, failStage: 0 };

export const useGloam = create<GmStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      cleared: (stage, shards, hearts, boss, caught) => set((s) => ({
        stage: stage + 1, best: Math.max(s.best, stage + 1), shards: s.shards + shards, hearts: Math.max(1, Math.min(5, hearts)),
        wins: s.wins + 1, bosses: s.bosses + (boss ? 1 : 0), caught: s.caught + caught, fails: 0, failStage: 0,
      })),
      // out of hearts: the stage starts over with three (and half the shards you'd picked up)
      failed: (stage, shards, caught) => set((s) => ({
        shards: s.shards + Math.floor(shards / 2), hearts: 3, caught: s.caught + caught,
        fails: s.failStage === stage ? s.fails + 1 : 1, failStage: stage,
      })),
      buy: (id, cost) => {
        const s = get();
        if (s.owned.includes(id) || s.shards < cost) return false;
        set({ shards: s.shards - cost, owned: [...s.owned, id], light: id });
        return true;
      },
      carry: (id) => set((s) => (s.owned.includes(id) ? { light: id } : s)),
      sawTip: (t) => set((s) => (s.tips.includes(t) ? s : { tips: [...s.tips, t].slice(-40) })),
      started: () => set((s) => ({ plays: s.plays + 1 })),
    }),
    { name: "momoblobs-gloam", version: 1, storage: createJSONStorage(() => localStorage), migrate: (old) => ({ ...FRESH, ...(old as Partial<GmSave>) }) as GmStore },
  ),
);
export function useGloamHydrated() {
  return useSyncExternalStore((cb) => useGloam.persist.onFinishHydration(cb), () => useGloam.persist.hasHydrated(), () => false);
}
/** the assist for the stage you're on: 0 normally, up to 1 after it has beaten you a few times in a row */
export function assistFor(stage: number): number {
  const s = useGloam.getState();
  if (s.failStage !== stage) return 0;
  // past 1 after five losses in a row: one of the stage's creatures stays away
  return s.fails >= 5 ? 1.2 : Math.min(1, Math.max(0, (s.fails - 1) * 0.34));
}
