// Flarepoint Heroes — progress on this device: the stage you're on (you come back to it next time), the best stage
// reached, your hero and the skin each hero wears, your main gun, the coins banked for the skin shop and the skins you
// own, your settings (look speed, auto-fire, aim assist), the tips you've seen, a few totals, and how many times in a
// row the current stage has beaten you (after a couple, the rivals ease off a little).
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { GunId, HeroId } from "./gear";

interface FlSave {
  stage: number; best: number; coins: number; hero: HeroId; wear: Record<HeroId, string>; owned: string[]; gun: GunId;
  sens: number; autoFire: boolean; aimAssist: boolean; tips: string[];
  plays: number; wins: number; bosses: number; kills: number; fails: number; failStage: number;
}
interface FlStore extends FlSave {
  cleared: (stage: number, coins: number, kills: number, boss: boolean) => void;
  failed: (stage: number, coins: number) => void;
  buy: (id: string, cost: number) => boolean;
  pickHero: (h: HeroId) => void;
  wearSkin: (h: HeroId, id: string) => void;
  pickGun: (g: GunId) => void;
  set: (o: Partial<Pick<FlSave, "sens" | "autoFire" | "aimAssist">>) => void;
  sawTip: (t: string) => void;
  started: () => void;
}
const FRESH: FlSave = {
  stage: 1, best: 1, coins: 0, hero: "nova", wear: { brix: "brix", sora: "sora", rook: "rook", nova: "nova" }, owned: ["brix", "sora", "rook", "nova"], gun: "ranger",
  sens: 1, autoFire: true, aimAssist: true, tips: [], plays: 0, wins: 0, bosses: 0, kills: 0, fails: 0, failStage: 0,
};

export const useFlarepoint = create<FlStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      cleared: (stage, coins, kills, boss) => set((s) => ({
        stage: stage + 1, best: Math.max(s.best, stage + 1), coins: s.coins + coins, wins: s.wins + 1, bosses: s.bosses + (boss ? 1 : 0), kills: s.kills + kills, fails: 0, failStage: 0,
      })),
      failed: (stage, coins) => set((s) => ({ coins: s.coins + coins, fails: s.failStage === stage ? s.fails + 1 : 1, failStage: stage })),
      buy: (id, cost) => {
        const s = get();
        if (s.owned.includes(id) || s.coins < cost) return false;
        set({ coins: s.coins - cost, owned: [...s.owned, id] });
        return true;
      },
      pickHero: (h) => set({ hero: h }),
      wearSkin: (h, id) => set((s) => (s.owned.includes(id) ? { hero: h, wear: { ...s.wear, [h]: id } } : s)),
      pickGun: (g) => set({ gun: g }),
      set: (o) => set(o),
      sawTip: (t) => set((s) => (s.tips.includes(t) ? s : { tips: [...s.tips, t].slice(-40) })),
      started: () => set((s) => ({ plays: s.plays + 1 })),
    }),
    { name: "momoblobs-flarepoint", version: 1, storage: createJSONStorage(() => localStorage), migrate: (old) => ({ ...FRESH, ...(old as Partial<FlSave>) }) as FlStore },
  ),
);
export function useFlarepointHydrated() {
  return useSyncExternalStore((cb) => useFlarepoint.persist.onFinishHydration(cb), () => useFlarepoint.persist.hasHydrated(), () => false);
}
/** the help for the stage you're on: 0 normally, growing each time it beats you after the first, up to 1.5 */
export function assistFor(stage: number): number {
  const s = useFlarepoint.getState();
  if (s.failStage !== stage) return 0;
  return Math.min(1.5, Math.max(0, (s.fails - 1) * 0.3));
}
