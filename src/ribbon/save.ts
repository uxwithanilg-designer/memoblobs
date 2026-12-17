// Ribbon Rush progress on this device: the stage and the heat you're on (saved at the start of every heat, so leave
// mid-cup and you come back to the same heat), coins, hearts, the cars, guns and bombs you own and use, the upgrades,
// auto-fire and auto-gas, the tutorial, your medal counts and best times, and a few totals.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { BOMBS, CARS, GUNS, MAX_UP, upCost, type BombId, type CarId, type GunId, type UpgradeId } from "./gear";

export const START_LIVES = 3, MAX_LIVES = 6;
export type Medal = 0 | 1 | 2 | 3 | 4; // none, bronze, silver, gold, apex
interface RibbonSave {
  stage: number; heat: number; coins: number; lives: number;
  car: CarId; cars: CarId[]; gun: GunId; guns: GunId[]; bomb: BombId; bombKinds: BombId[];
  upgrades: Record<UpgradeId, number>; tutorial: boolean; autoFire: boolean; autoGas: boolean; best: number;
  medals: [number, number, number, number]; records: Record<string, number>; heatMedals: Medal[];
  km: number; bosses: number; heats: number; secs: number; stunts: number;
}
interface RibbonStore extends RibbonSave {
  setCoins: (n: number) => void; setLives: (n: number) => void;
  checkpoint: (stage: number, heat: number) => void;
  finishHeat: (key: string, time: number, medal: Medal, idx: number) => boolean;
  addTotals: (km: number, bosses: number, secs: number, stunts: number) => void;
  buyCar: (id: CarId) => boolean; useCar: (id: CarId) => void;
  buyGun: (id: GunId) => boolean; useGun: (id: GunId) => void;
  buyBomb: (id: BombId) => boolean; useBomb: (id: BombId) => void;
  upgrade: (id: UpgradeId) => boolean; sawTutorial: () => void; setAutoFire: (on: boolean) => void; setAutoGas: (on: boolean) => void;
}
const FRESH: RibbonSave = {
  stage: 1, heat: 0, coins: 0, lives: START_LIVES,
  car: "comet", cars: ["comet"], gun: "blaster", guns: ["blaster"], bomb: "spike", bombKinds: ["spike", "oil"],
  upgrades: { engine: 0, nitro: 0, grip: 0, armor: 0, power: 0, magnet: 0, recharge: 0, luck: 0 }, tutorial: false, autoFire: true, autoGas: false, best: 1,
  medals: [0, 0, 0, 0], records: {}, heatMedals: [],
  km: 0, bosses: 0, heats: 0, secs: 0, stunts: 0,
};
export const useRibbon = create<RibbonStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      setLives: (n) => set({ lives: Math.max(1, Math.min(MAX_LIVES, n)) }),
      checkpoint: (stage, heat) => set((s) => ({ stage, heat, best: Math.max(s.best, stage), heatMedals: stage !== s.stage ? [] : heat === 0 ? [] : s.heatMedals })),
      finishHeat: (key, time, medal, idx) => {
        const s = get(), old = s.records[key], rec = !old || time < old;
        const records = { ...s.records }; if (rec) records[key] = Math.round(time * 1000) / 1000;
        const keys = Object.keys(records); if (keys.length > 400) for (const k of keys.slice(0, keys.length - 400)) delete records[k];
        const medals = [...s.medals] as RibbonSave["medals"]; if (medal > 0) medals[medal - 1]++;
        const hm = [...s.heatMedals]; hm[idx] = medal;
        set({ records, medals, heatMedals: hm, heats: s.heats + 1 });
        return rec && !!old;
      },
      addTotals: (km, b, secs, st) => set((x) => ({ km: x.km + km, bosses: x.bosses + b, secs: x.secs + secs, stunts: x.stunts + st })),
      buyCar: (id) => { const s = get(), c = CARS.find((x) => x.id === id); if (!c || s.cars.includes(id) || s.coins < c.price) return false; set({ coins: s.coins - c.price, cars: [...s.cars, id], car: id }); return true; },
      useCar: (id) => { if (get().cars.includes(id)) set({ car: id }); },
      buyGun: (id) => { const s = get(), g = GUNS.find((x) => x.id === id); if (!g || s.guns.includes(id) || s.coins < g.price) return false; set({ coins: s.coins - g.price, guns: [...s.guns, id], gun: id }); return true; },
      useGun: (id) => { if (get().guns.includes(id)) set({ gun: id }); },
      buyBomb: (id) => { const s = get(), b = BOMBS.find((x) => x.id === id); if (!b || s.bombKinds.includes(id) || s.coins < b.price) return false; set({ coins: s.coins - b.price, bombKinds: [...s.bombKinds, id], bomb: id }); return true; },
      useBomb: (id) => { if (get().bombKinds.includes(id)) set({ bomb: id }); },
      upgrade: (id) => { const s = get(), lv = s.upgrades[id] ?? 0, c = upCost(lv); if (lv >= MAX_UP || s.coins < c) return false; set({ coins: s.coins - c, upgrades: { ...s.upgrades, [id]: lv + 1 } }); return true; },
      sawTutorial: () => set({ tutorial: true }),
      setAutoFire: (on) => set({ autoFire: on }),
      setAutoGas: (on) => set({ autoGas: on }),
    }),
    { name: "momoblobs-ribbonrush", version: 1, storage: createJSONStorage(() => localStorage) },
  ),
);
export function useRibbonHydrated() {
  return useSyncExternalStore((cb) => useRibbon.persist.onFinishHydration(cb), () => useRibbon.persist.hasHydrated(), () => false);
}
