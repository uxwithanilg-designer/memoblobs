// Umbra Legion progress on this device: the stage and the battle (leg) you're on (saved at the start of every battle,
// so leave mid-stage and you come back to the same battle), coins, hearts, the blades, sidearms and bombs you own and
// use, the upgrades, the size of the shadow army you carry between battles, the tutorial, and a few totals.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { BLADES, BOMBS, SIDES, UPGRADES, upgradeCost, type BladeId, type BombId, type SideId, type UpgradeId } from "./gear";

export const START_LIVES = 3, MAX_LIVES = 6;
interface UmbraSave {
  stage: number; leg: number; coins: number; lives: number;
  blade: BladeId; blades: BladeId[]; side: SideId; sides: SideId[]; bomb: BombId; bombs: BombId[];
  upgrades: Record<UpgradeId, number>; tutorial: boolean; autoArise: boolean; best: number;
  legs: number; bosses: number; kills: number; risen: number; secs: number;
}
interface UmbraStore extends UmbraSave {
  setCoins: (n: number) => void; setLives: (n: number) => void;
  checkpoint: (stage: number, leg: number) => void;
  addTotals: (legs: number, bosses: number, kills: number, risen: number, secs: number) => void;
  buyBlade: (id: BladeId) => boolean; useBlade: (id: BladeId) => void;
  buySide: (id: SideId) => boolean; useSide: (id: SideId) => void;
  buyBomb: (id: BombId) => boolean; useBomb: (id: BombId) => void;
  upgrade: (id: UpgradeId) => boolean; sawTutorial: () => void; setAutoArise: (on: boolean) => void;
}
const FRESH: UmbraSave = {
  stage: 1, leg: 0, coins: 0, lives: START_LIVES,
  blade: "dusk", blades: ["dusk"], side: "xbow", sides: ["xbow"], bomb: "soul", bombs: ["soul"],
  upgrades: { might: 0, vitality: 0, swift: 0, legion: 0, reach: 0, command: 0, greed: 0, recharge: 0 }, tutorial: false, autoArise: true, best: 1,
  legs: 0, bosses: 0, kills: 0, risen: 0, secs: 0,
};
export const useUmbra = create<UmbraStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      setLives: (n) => set({ lives: Math.max(1, Math.min(MAX_LIVES, n)) }),
      checkpoint: (stage, leg) => set((s) => ({ stage, leg, best: Math.max(s.best, stage) })),
      addTotals: (l, b, k, r, secs) => set((x) => ({ legs: x.legs + l, bosses: x.bosses + b, kills: x.kills + k, risen: x.risen + r, secs: x.secs + secs })),
      buyBlade: (id) => { const s = get(), g = BLADES.find((x) => x.id === id); if (!g || s.blades.includes(id) || s.coins < g.price) return false; set({ coins: s.coins - g.price, blades: [...s.blades, id], blade: id }); return true; },
      useBlade: (id) => { if (get().blades.includes(id)) set({ blade: id }); },
      buySide: (id) => { const s = get(), g = SIDES.find((x) => x.id === id); if (!g || s.sides.includes(id) || s.coins < g.price) return false; set({ coins: s.coins - g.price, sides: [...s.sides, id], side: id }); return true; },
      useSide: (id) => { if (get().sides.includes(id)) set({ side: id }); },
      buyBomb: (id) => { const s = get(), b = BOMBS.find((x) => x.id === id); if (!b || s.bombs.includes(id) || s.coins < b.price) return false; set({ coins: s.coins - b.price, bombs: [...s.bombs, id], bomb: id }); return true; },
      useBomb: (id) => { if (get().bombs.includes(id)) set({ bomb: id }); },
      upgrade: (id) => { const s = get(), u = UPGRADES.find((x) => x.id === id), lv = s.upgrades[id] ?? 0; if (!u || lv >= u.max) return false; const c = upgradeCost(u, lv); if (s.coins < c) return false; set({ coins: s.coins - c, upgrades: { ...s.upgrades, [id]: lv + 1 } }); return true; },
      sawTutorial: () => set({ tutorial: true }),
      setAutoArise: (on) => set({ autoArise: on }),
    }),
    { name: "momoblobs-umbra", version: 1, storage: createJSONStorage(() => localStorage) },
  ),
);
export function useUmbraHydrated() {
  return useSyncExternalStore((cb) => useUmbra.persist.onFinishHydration(cb), () => useUmbra.persist.hasHydrated(), () => false);
}
