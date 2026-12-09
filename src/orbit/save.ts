// Orbit Up — progress on this device: the stage you are on (you come back to it next time), the last checkpoint ring
// you rolled through inside it (with the level you had there), the best stage reached, which tips you've seen and a
// few totals. Coins go to the site-wide wallet.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export interface Checkpoint {
  stage: number; sector: number; level: number; gulps: number; dust: number; comets: number; bumps: number;
  /** hearts left at that ring, and the guardian gate you'd go back to when they run out */
  hearts?: number; gate?: { sector: number; level: number };
}
interface OrbitSave { stage: number; best: number; cp: Checkpoint | null; tips: string[]; plays: number; planets: number; blocks: number; bosses: number; bestLevel: number }
interface OrbitStore extends OrbitSave {
  cleared: (stage: number, planets: number, blocks: number, boss: boolean, level: number) => void;
  checkpoint: (cp: Checkpoint) => void;
  clearCheckpoint: () => void;
  sawTip: (t: string) => void;
  started: () => void;
}
const FRESH: OrbitSave = { stage: 1, best: 1, cp: null, tips: [], plays: 0, planets: 0, blocks: 0, bosses: 0, bestLevel: 1 };

export const useOrbit = create<OrbitStore>()(
  persist(
    (set) => ({
      ...FRESH,
      cleared: (stage, planets, blocks, boss, level) => set((s) => ({
        stage: stage + 1, best: Math.max(s.best, stage + 1), cp: null,
        planets: s.planets + planets, blocks: s.blocks + blocks, bosses: s.bosses + (boss ? 1 : 0), bestLevel: Math.max(s.bestLevel, level),
      })),
      checkpoint: (cp) => set((s) => ({ cp, bestLevel: Math.max(s.bestLevel, cp.level) })),
      clearCheckpoint: () => set({ cp: null }),
      sawTip: (t) => set((s) => (s.tips.includes(t) ? s : { tips: [...s.tips, t].slice(-40) })),
      started: () => set((s) => ({ plays: s.plays + 1 })),
    }),
    { name: "momoblobs-orbitup", version: 1, storage: createJSONStorage(() => localStorage), migrate: (old) => ({ ...FRESH, ...(old as Partial<OrbitSave>) }) as OrbitStore },
  ),
);
export function useOrbitHydrated() {
  return useSyncExternalStore((cb) => useOrbit.persist.onFinishHydration(cb), () => useOrbit.persist.hasHydrated(), () => false);
}
