// Grinjack progress on this device: the stage and the floor you're on (saved at the start of every floor, so leave
// mid-stage and you come back to the same floor), coins, hearts, the guns and bombs you own and use, the upgrades,
// auto-fire, the tutorial, and a few totals.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { BOMBS, GUNS, MAX_UP, upCost, type BombId, type GunId, type UpgradeId } from "./gear";

export const START_LIVES = 3, MAX_LIVES = 6;
interface GrinSave {
  stage: number; floor: number; coins: number; lives: number;
  gun: GunId; guns: GunId[]; bomb: BombId; bombKinds: BombId[];
  upgrades: Record<UpgradeId, number>; tutorial: boolean; autoFire: boolean; best: number; sens: number;
  floors: number; bosses: number; pops: number; secs: number; caught: number;
}
interface GrinStore extends GrinSave {
  setCoins: (n: number) => void; setLives: (n: number) => void;
  checkpoint: (stage: number, floor: number) => void;
  addTotals: (floors: number, bosses: number, pops: number, secs: number, caught: number) => void;
  buyGun: (id: GunId) => boolean; useGun: (id: GunId) => void;
  buyBomb: (id: BombId) => boolean; useBomb: (id: BombId) => void;
  upgrade: (id: UpgradeId) => boolean; sawTutorial: () => void; setAutoFire: (on: boolean) => void; setSens: (v: number) => void;
}
const FRESH: GrinSave = {
  stage: 1, floor: 0, coins: 0, lives: START_LIVES,
  gun: "flash", guns: ["flash"], bomb: "flashbang", bombKinds: ["flashbang", "glow"],
  upgrades: { legs: 0, lungs: 0, battery: 0, armor: 0, light: 0, magnet: 0, luck: 0, ears: 0 }, tutorial: false, autoFire: true, best: 1, sens: 1,
  floors: 0, bosses: 0, pops: 0, secs: 0, caught: 0,
};
export const useGrin = create<GrinStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      setLives: (n) => set({ lives: Math.max(1, Math.min(MAX_LIVES, n)) }),
      checkpoint: (stage, floor) => set((s) => ({ stage, floor, best: Math.max(s.best, stage) })),
      addTotals: (f, b, p, secs, c) => set((x) => ({ floors: x.floors + f, bosses: x.bosses + b, pops: x.pops + p, secs: x.secs + secs, caught: x.caught + c })),
      buyGun: (id) => { const s = get(), g = GUNS.find((x) => x.id === id); if (!g || s.guns.includes(id) || s.coins < g.price) return false; set({ coins: s.coins - g.price, guns: [...s.guns, id], gun: id }); return true; },
      useGun: (id) => { if (get().guns.includes(id)) set({ gun: id }); },
      buyBomb: (id) => { const s = get(), b = BOMBS.find((x) => x.id === id); if (!b || s.bombKinds.includes(id) || s.coins < b.price) return false; set({ coins: s.coins - b.price, bombKinds: [...s.bombKinds, id], bomb: id }); return true; },
      useBomb: (id) => { if (get().bombKinds.includes(id)) set({ bomb: id }); },
      upgrade: (id) => { const s = get(), lv = s.upgrades[id] ?? 0, c = upCost(lv); if (lv >= MAX_UP || s.coins < c) return false; set({ coins: s.coins - c, upgrades: { ...s.upgrades, [id]: lv + 1 } }); return true; },
      sawTutorial: () => set({ tutorial: true }),
      setAutoFire: (on) => set({ autoFire: on }),
      setSens: (v) => set({ sens: Math.max(0.4, Math.min(2.2, v)) }),
    }),
    { name: "momoblobs-grinjack", version: 1, storage: createJSONStorage(() => localStorage) },
  ),
);
export function useGrinHydrated() {
  return useSyncExternalStore((cb) => useGrin.persist.onFinishHydration(cb), () => useGrin.persist.hasHydrated(), () => false);
}
