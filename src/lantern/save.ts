// Lanternlost — progress on this device: the stage you're on (you come back to it next time), the best stage reached,
// your hearts and flares (they carry from floor to floor), the tokens you've banked for the lantern shop, the lanterns
// you own and carry, the Field Journal (every thing you've met), the tips you've seen, a few totals and how many times
// in a row the current stage beat you (after a few, the halls go a little easier on you).
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { MonKind } from "./worlds";

/** the lanterns in the shop: each throws its light further, wider, or lasts longer on a battery */
export interface Lantern { id: string; name: string; cost: number; range: number; cone: number; battery: number; col: string; blurb: string }
export const LANTERNS: Lantern[] = [
  { id: "camp", name: "Camp Lantern", cost: 0, range: 1, cone: 1, battery: 1, col: "#ffd9a0", blurb: "Warm and steady." },
  { id: "brass", name: "Brass Lamp", cost: 40, range: 1.12, cone: 0.95, battery: 1.1, col: "#fff0d0", blurb: "Reaches a little further." },
  { id: "moth", name: "Moth Glass", cost: 90, range: 1, cone: 1.25, battery: 1.15, col: "#e8ffd8", blurb: "A wide, soft glow." },
  { id: "ember", name: "Ember Wick", cost: 160, range: 1.05, cone: 1.05, battery: 1.5, col: "#ffb070", blurb: "Burns for ages." },
  { id: "frost", name: "Frost Beam", cost: 260, range: 1.3, cone: 0.85, battery: 1.15, col: "#cfe6ff", blurb: "A long, cold beam." },
  { id: "neon", name: "Neon Tube", cost: 380, range: 1.18, cone: 1.18, battery: 1.25, col: "#ffb0f0", blurb: "Wide and far." },
  { id: "halo", name: "Halo Lamp", cost: 540, range: 1.26, cone: 1.24, battery: 1.45, col: "#d8e4ff", blurb: "Silver light that lasts." },
  { id: "sun", name: "Pocket Sun", cost: 760, range: 1.4, cone: 1.32, battery: 1.7, col: "#fff6c8", blurb: "Daylight in a jar." },
];
export const lanternById = (id: string) => LANTERNS.find((l) => l.id === id) ?? LANTERNS[0];

interface LnSave {
  stage: number; best: number; hearts: number; flares: number; tokens: number; owned: string[]; lantern: string; tips: string[]; journal: string[];
  plays: number; wins: number; bosses: number; caught: number; fails: number; failStage: number;
}
interface LnStore extends LnSave {
  cleared: (stage: number, tokens: number, hearts: number, flares: number, boss: boolean, caught: number) => void;
  failed: (stage: number, tokens: number, caught: number) => void;
  buy: (id: string, cost: number) => boolean;
  carry: (id: string) => void;
  sawTip: (t: string) => void;
  met: (k: MonKind) => boolean;
  started: () => void;
}
const FRESH: LnSave = { stage: 1, best: 1, hearts: 3, flares: 1, tokens: 0, owned: ["camp"], lantern: "camp", tips: [], journal: [], plays: 0, wins: 0, bosses: 0, caught: 0, fails: 0, failStage: 0 };

export const useLantern = create<LnStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      cleared: (stage, tokens, hearts, flares, boss, caught) => set((s) => ({
        stage: stage + 1, best: Math.max(s.best, stage + 1), tokens: s.tokens + tokens, hearts: Math.max(1, Math.min(5, hearts)), flares: Math.max(1, Math.min(3, flares)),
        wins: s.wins + 1, bosses: s.bosses + (boss ? 1 : 0), caught: s.caught + caught, fails: 0, failStage: 0,
      })),
      // out of hearts: the stage starts over with three (and half the tokens you'd picked up)
      failed: (stage, tokens, caught) => set((s) => ({
        tokens: s.tokens + Math.floor(tokens / 2), hearts: 3, flares: Math.max(1, s.flares), caught: s.caught + caught,
        fails: s.failStage === stage ? s.fails + 1 : 1, failStage: stage,
      })),
      buy: (id, cost) => {
        const s = get();
        if (s.owned.includes(id) || s.tokens < cost) return false;
        set({ tokens: s.tokens - cost, owned: [...s.owned, id], lantern: id });
        return true;
      },
      carry: (id) => set((s) => (s.owned.includes(id) ? { lantern: id } : s)),
      sawTip: (t) => set((s) => (s.tips.includes(t) ? s : { tips: [...s.tips, t].slice(-40) })),
      met: (k) => { const s = get(); if (s.journal.includes(k)) return false; set({ journal: [...s.journal, k] }); return true; },
      started: () => set((s) => ({ plays: s.plays + 1 })),
    }),
    { name: "momoblobs-lantern", version: 1, storage: createJSONStorage(() => localStorage), migrate: (old) => ({ ...FRESH, ...(old as Partial<LnSave>) }) as LnStore },
  ),
);
export function useLanternHydrated() {
  return useSyncExternalStore((cb) => useLantern.persist.onFinishHydration(cb), () => useLantern.persist.hasHydrated(), () => false);
}
/** the assist for the stage you're on: 0 normally, up to 1 after it has beaten you a few times in a row */
export function assistFor(stage: number): number {
  const s = useLantern.getState();
  if (s.failStage !== stage) return 0;
  return Math.min(1, Math.max(0, (s.fails - 1) * 0.34));
}
