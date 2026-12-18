// Brinefire Corsairs progress on this device: the voyage (stage) and the mission (leg) you're on (saved at the start
// of every mission, so leave mid-voyage and you come back to the same mission), gold, hearts, the ships, shot and
// specials you own and use, the upgrades, the tutorial, and a few totals.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { HULLS, SHOTS, SPECIALS, UPGRADES, upgradeCost, type HullId, type ShotId, type SpecialId, type UpgradeId } from "./gear";

export const START_LIVES = 3, MAX_LIVES = 6;
interface BrineSave {
  stage: number; leg: number; coins: number; lives: number;
  hull: HullId; hulls: HullId[]; shot: ShotId; shots: ShotId[]; special: SpecialId; specials: SpecialId[];
  upgrades: Record<UpgradeId, number>; tutorial: boolean; autoFire: boolean; best: number;
  legs: number; bosses: number; sunk: number; plunder: number; secs: number;
}
interface BrineStore extends BrineSave {
  setCoins: (n: number) => void; setLives: (n: number) => void;
  checkpoint: (stage: number, leg: number) => void;
  addTotals: (legs: number, bosses: number, sunk: number, plunder: number, secs: number) => void;
  buyHull: (id: HullId) => boolean; useHull: (id: HullId) => void;
  buyShot: (id: ShotId) => boolean; useShot: (id: ShotId) => void;
  buySpecial: (id: SpecialId) => boolean; useSpecial: (id: SpecialId) => void;
  upgrade: (id: UpgradeId) => boolean; sawTutorial: () => void; setAutoFire: (on: boolean) => void;
}
const FRESH: BrineSave = {
  stage: 1, leg: 0, coins: 0, lives: START_LIVES,
  hull: "sloop", hulls: ["sloop"], shot: "iron", shots: ["iron"], special: "keg", specials: ["keg"],
  upgrades: { cannons: 0, hullplate: 0, sails: 0, reload: 0, range: 0, crew: 0, greed: 0, rudder: 0 }, tutorial: false, autoFire: true, best: 1,
  legs: 0, bosses: 0, sunk: 0, plunder: 0, secs: 0,
};
export const useBrine = create<BrineStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      setLives: (n) => set({ lives: Math.max(1, Math.min(MAX_LIVES, n)) }),
      checkpoint: (stage, leg) => set((s) => ({ stage, leg, best: Math.max(s.best, stage) })),
      addTotals: (l, b, k, p, secs) => set((x) => ({ legs: x.legs + l, bosses: x.bosses + b, sunk: x.sunk + k, plunder: x.plunder + p, secs: x.secs + secs })),
      buyHull: (id) => { const s = get(), h = HULLS.find((x) => x.id === id); if (!h || s.hulls.includes(id) || s.coins < h.price) return false; set({ coins: s.coins - h.price, hulls: [...s.hulls, id], hull: id }); return true; },
      useHull: (id) => { if (get().hulls.includes(id)) set({ hull: id }); },
      buyShot: (id) => { const s = get(), g = SHOTS.find((x) => x.id === id); if (!g || s.shots.includes(id) || s.coins < g.price) return false; set({ coins: s.coins - g.price, shots: [...s.shots, id], shot: id }); return true; },
      useShot: (id) => { if (get().shots.includes(id)) set({ shot: id }); },
      buySpecial: (id) => { const s = get(), b = SPECIALS.find((x) => x.id === id); if (!b || s.specials.includes(id) || s.coins < b.price) return false; set({ coins: s.coins - b.price, specials: [...s.specials, id], special: id }); return true; },
      useSpecial: (id) => { if (get().specials.includes(id)) set({ special: id }); },
      upgrade: (id) => { const s = get(), u = UPGRADES.find((x) => x.id === id), lv = s.upgrades[id] ?? 0; if (!u || lv >= u.max) return false; const c = upgradeCost(u, lv); if (s.coins < c) return false; set({ coins: s.coins - c, upgrades: { ...s.upgrades, [id]: lv + 1 } }); return true; },
      sawTutorial: () => set({ tutorial: true }),
      setAutoFire: (on) => set({ autoFire: on }),
    }),
    { name: "momoblobs-brine", version: 1, storage: createJSONStorage(() => localStorage) },
  ),
);
export function useBrineHydrated() {
  return useSyncExternalStore((cb) => useBrine.persist.onFinishHydration(cb), () => useBrine.persist.hasHydrated(), () => false);
}
