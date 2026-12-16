// Coilfeast — progress on this device: the stage you are on (you come back to it next time), the best stage reached,
// your skin and the skins you own, the tips you've seen and a few totals. Coins go to the site-wide wallet.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { PLAYER_SKINS, SKINS } from "./skins";

interface CoilSave {
  /** the stage to play next (the one you stopped on) */
  stage: number;
  best: number;
  skin: number;
  owned: number[];
  /** hearts you carry into the next stage (you start a fresh run with 3) */
  hearts: number;
  /** fails on the current stage in a row (the game eases a stage you're stuck on) */
  fails: number;
  tips: string[];
  plays: number;
  takedowns: number;
  bosses: number;
}
interface CoilStore extends CoilSave {
  cleared: (stage: number, takedowns: number, boss: boolean, hearts: number) => void;
  failed: () => void;
  setSkin: (i: number) => void;
  own: (i: number) => void;
  sawTip: (t: string) => void;
  started: () => void;
}
const FRESH: CoilSave = { stage: 1, best: 1, skin: 0, owned: SKINS.slice(0, PLAYER_SKINS).map((s, i) => (s.price === 0 ? i : -1)).filter((i) => i >= 0), hearts: 3, fails: 0, tips: [], plays: 0, takedowns: 0, bosses: 0 };

export const useCoil = create<CoilStore>()(
  persist(
    (set) => ({
      ...FRESH,
      cleared: (stage, takedowns, boss, hearts) => set((s) => ({ stage: stage + 1, best: Math.max(s.best, stage + 1), takedowns: s.takedowns + takedowns, bosses: s.bosses + (boss ? 1 : 0), hearts: Math.max(3, Math.min(5, hearts)), fails: 0 })),
      failed: () => set((s) => ({ fails: s.fails + 1, hearts: 3 })),
      setSkin: (i) => set((s) => (s.owned.includes(i) ? { skin: i } : s)),
      own: (i) => set((s) => (s.owned.includes(i) ? s : { owned: [...s.owned, i], skin: i })),
      sawTip: (t) => set((s) => (s.tips.includes(t) ? s : { tips: [...s.tips, t].slice(-40) })),
      started: () => set((s) => ({ plays: s.plays + 1 })),
    }),
    { name: "momoblobs-coilfeast", version: 1, storage: createJSONStorage(() => localStorage), migrate: (old) => ({ ...FRESH, ...(old as Partial<CoilSave>) }) as CoilStore },
  ),
);
export function useCoilHydrated() {
  return useSyncExternalStore((cb) => useCoil.persist.onFinishHydration(cb), () => useCoil.persist.hasHydrated(), () => false);
}
