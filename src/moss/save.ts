// Mossblade — progress on this device: the stage you are on and the last flag you touched in it (you come back right
// there next time), the best stage reached, your cloak, which goal tips you've seen and a few totals. Coins go to the
// site-wide wallet.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export const CLOAKS = [
  { name: "Moss", col: "#3ab84a", unlock: 1 }, { name: "Maple", col: "#e8602a", unlock: 26 }, { name: "Frost", col: "#5ab0f0", unlock: 76 },
  { name: "Blossom", col: "#ff7ab8", unlock: 151 }, { name: "Night", col: "#6a4ac8", unlock: 301 }, { name: "Sun", col: "#ffc83a", unlock: 501 },
];
interface MossSave { stage: number; best: number; cloak: number; tips: string[]; plays: number; kills: number; seeds: number; bosses: number; cpStage: number; cp: number }
interface MossStore extends MossSave {
  cleared: (stage: number, kills: number, seeds: number, boss: boolean) => void;
  setCloak: (i: number) => void;
  sawTip: (t: string) => void;
  started: () => void;
  setCheckpoint: (stage: number, cp: number) => void;
}
const FRESH: MossSave = { stage: 1, best: 1, cloak: 0, tips: [], plays: 0, kills: 0, seeds: 0, bosses: 0, cpStage: 0, cp: -1 };

export const useMoss = create<MossStore>()(
  persist(
    (set) => ({
      ...FRESH,
      cleared: (stage, kills, seeds, boss) => set((s) => ({ stage: stage + 1, best: Math.max(s.best, stage + 1), kills: s.kills + kills, seeds: s.seeds + seeds, bosses: s.bosses + (boss ? 1 : 0), cpStage: 0, cp: -1 })),
      setCheckpoint: (stage, cp) => set({ cpStage: stage, cp }),
      setCloak: (i) => set({ cloak: Math.max(0, Math.min(CLOAKS.length - 1, i)) }),
      sawTip: (t) => set((s) => (s.tips.includes(t) ? s : { tips: [...s.tips, t].slice(-40) })),
      started: () => set((s) => ({ plays: s.plays + 1 })),
    }),
    { name: "momoblobs-mossblade", version: 1, storage: createJSONStorage(() => localStorage), migrate: (old) => ({ ...FRESH, ...(old as Partial<MossSave>) }) as MossStore },
  ),
);
export function useMossHydrated() {
  return useSyncExternalStore((cb) => useMoss.persist.onFinishHydration(cb), () => useMoss.persist.hasHydrated(), () => false);
}
