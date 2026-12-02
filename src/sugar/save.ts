// Sugarfall progress on this device: the stage and round you're on (leave in the middle of a stage and come back to
// the same round), coins, boosters, a few journey totals, and the play settings.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type Booster = "hammer" | "shuffle" | "rocket" | "moves";
export const BOOSTERS: { id: Booster; icon: string; name: string; text: string; price: number }[] = [
  { id: "hammer", icon: "🔨", name: "Candy Hammer", text: "Smash any one candy or obstacle.", price: 300 },
  { id: "shuffle", icon: "🔀", name: "Shuffle", text: "Mix the candies up (no move used).", price: 200 },
  { id: "rocket", icon: "🚀", name: "Rocket Drop", text: "Turn a candy you tap into a rocket.", price: 350 },
  { id: "moves", icon: "➕", name: "+5 Moves", text: "Five extra moves when you run out.", price: 450 },
];
interface SugarSave {
  stage: number; round: number; coins: number; boosters: Record<Booster, number>;
  best: number; rounds: number; bosses: number; duels: number; specials: number;
  seenHelp: boolean; cine: boolean; shake: boolean; hints: boolean;
}
interface SugarStore extends SugarSave {
  setCoins: (n: number) => void;
  setRound: (stage: number, round: number) => void;
  clearStage: (stage: number, boss: boolean) => void;
  roundWon: (duel: boolean, specials: number) => void;
  useBooster: (b: Booster) => boolean;
  buyBooster: (b: Booster) => boolean;
  sawHelp: () => void; setCine: (on: boolean) => void; setShake: (on: boolean) => void; setHints: (on: boolean) => void;
  goStage: (n: number) => void;
}
const FRESH: SugarSave = {
  stage: 1, round: 0, coins: 0, boosters: { hammer: 2, shuffle: 2, rocket: 1, moves: 1 }, best: 0, rounds: 0, bosses: 0, duels: 0, specials: 0,
  seenHelp: false, cine: true, shake: true, hints: true,
};

export const useSugar = create<SugarStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      setRound: (stage, round) => set((s) => (stage === s.stage ? { round } : {})),
      clearStage: (stage, boss) => set((s) => {
        const next = Math.max(s.stage, stage + 1);
        // every fifth stage tops the boosters up a little
        const gift = (stage + 1) % 5 === 0;
        return { stage: next, round: 0, best: Math.max(s.best, stage), bosses: s.bosses + (boss ? 1 : 0), boosters: gift ? { ...s.boosters, hammer: s.boosters.hammer + 1, shuffle: s.boosters.shuffle + 1 } : s.boosters };
      }),
      roundWon: (duel, specials) => set((s) => ({ rounds: s.rounds + 1, duels: s.duels + (duel ? 1 : 0), specials: s.specials + specials })),
      useBooster: (b) => { const s = get(); if (s.boosters[b] <= 0) return false; set({ boosters: { ...s.boosters, [b]: s.boosters[b] - 1 } }); return true; },
      buyBooster: (b) => {
        const s = get(), it = BOOSTERS.find((x) => x.id === b)!;
        if (s.coins < it.price) return false;
        set({ coins: s.coins - it.price, boosters: { ...s.boosters, [b]: s.boosters[b] + 1 } });
        return true;
      },
      sawHelp: () => set({ seenHelp: true }),
      setCine: (on) => set({ cine: on }),
      setShake: (on) => set({ shake: on }),
      setHints: (on) => set({ hints: on }),
      goStage: (n) => set((s) => (n >= 1 && n <= Math.max(s.stage, s.best + 1) ? { stage: n, round: 0 } : {})),
    }),
    {
      name: "momoblobs-sugar", version: 1, storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ stage: s.stage, round: s.round, coins: s.coins, boosters: s.boosters, best: s.best, rounds: s.rounds, bosses: s.bosses, duels: s.duels, specials: s.specials, seenHelp: s.seenHelp, cine: s.cine, shake: s.shake, hints: s.hints }),
    },
  ),
);
export function useSugarHydrated() {
  return useSyncExternalStore((cb) => useSugar.persist.onFinishHydration(cb), () => useSugar.persist.hasHydrated(), () => false);
}
