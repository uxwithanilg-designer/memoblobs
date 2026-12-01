// Twinkle Tap progress on this device: the sector you're on, your stardust, the upgrades of this galaxy, totals, and
// when you were last here (your alien crew and planets keep collecting a little while you're away).
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { START, type Ups } from "./economy";

interface TwinkleSave {
  sector: number;
  dust: number;
  ups: Ups;
  taps: number;
  golden: number;
  bestCombo: number;
  lifetime: number;
  lastSeen: number;
  seenHelp: boolean;
  tips: string[];
}
interface TwinkleStore extends TwinkleSave {
  set: (p: Partial<TwinkleSave>) => void;
  sawHelp: () => void;
  sawTip: (t: string) => void;
}
const FRESH: TwinkleSave = { sector: 1, dust: 0, ups: { ...START }, taps: 0, golden: 0, bestCombo: 0, lifetime: 0, lastSeen: 0, seenHelp: false, tips: [] };

export const useTwinkle = create<TwinkleStore>()(
  persist(
    (set) => ({
      ...FRESH,
      set: (p) => set(p),
      sawHelp: () => set({ seenHelp: true }),
      sawTip: (t) => set((s) => (s.tips.includes(t) ? s : { tips: [...s.tips, t] })),
    }),
    { name: "momoblobs-twinkletap", version: 1, storage: createJSONStorage(() => localStorage), migrate: (old) => ({ ...FRESH, ...(old as Partial<TwinkleSave>) }) as TwinkleStore },
  ),
);
export function useTwinkleHydrated() {
  return useSyncExternalStore((cb) => useTwinkle.persist.onFinishHydration(cb), () => useTwinkle.persist.hasHydrated(), () => false);
}
