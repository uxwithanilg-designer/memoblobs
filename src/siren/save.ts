// Siren Strike progress on this device: the stage and the mission (phase) you're on — saved at the start of every
// phase, so leave mid-stage and you come back to the same mission — coins, lives, the cars, guns and bombs you own and
// use, the upgrades, the controls you've seen, auto-fire, and a few totals.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { BOMBS, GUNS, MAX_UP, RIDES, upCost, type BombId, type GunId, type RideId, type UpgradeId } from "./gear";

export const START_LIVES = 3, MAX_LIVES = 6;
interface SirenSave {
  stage: number; phase: number; coins: number; lives: number;
  ride: RideId; rides: RideId[]; gun: GunId; guns: GunId[]; bomb: BombId; bombKinds: BombId[];
  upgrades: Record<UpgradeId, number>; tutorial: boolean; autoFire: boolean; best: number; takedowns: number; bosses: number; secs: number;
}
interface SirenStore extends SirenSave {
  setCoins: (n: number) => void; setLives: (n: number) => void; addTotals: (takedowns: number, bosses: number, secs: number) => void;
  checkpoint: (stage: number, phase: number) => void;
  buyRide: (id: RideId) => boolean; useRide: (id: RideId) => void;
  buyGun: (id: GunId) => boolean; useGun: (id: GunId) => void;
  buyBomb: (id: BombId) => boolean; useBomb: (id: BombId) => void;
  upgrade: (id: UpgradeId) => boolean; sawTutorial: () => void; setAutoFire: (on: boolean) => void;
}
const FRESH: SirenSave = {
  stage: 1, phase: 0, coins: 0, lives: START_LIVES,
  ride: "cruiser", rides: ["cruiser"], gun: "twin", guns: ["twin"], bomb: "sticky", bombKinds: ["spikes", "sticky"],
  upgrades: { armor: 0, engine: 0, nitro: 0, power: 0, rate: 0, belt: 0, magnet: 0, luck: 0 }, tutorial: false, autoFire: true, best: 1, takedowns: 0, bosses: 0, secs: 0,
};
export const useSiren = create<SirenStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      setLives: (n) => set({ lives: Math.max(1, Math.min(MAX_LIVES, n)) }),
      addTotals: (t, b, s) => set((x) => ({ takedowns: x.takedowns + t, bosses: x.bosses + b, secs: x.secs + s })),
      checkpoint: (stage, phase) => set((s) => ({ stage, phase, best: Math.max(s.best, stage) })),
      buyRide: (id) => { const s = get(), r = RIDES.find((x) => x.id === id); if (!r || s.rides.includes(id) || s.coins < r.price) return false; set({ coins: s.coins - r.price, rides: [...s.rides, id], ride: id }); return true; },
      useRide: (id) => { if (get().rides.includes(id)) set({ ride: id }); },
      buyGun: (id) => { const s = get(), g = GUNS.find((x) => x.id === id); if (!g || s.guns.includes(id) || s.coins < g.price) return false; set({ coins: s.coins - g.price, guns: [...s.guns, id], gun: id }); return true; },
      useGun: (id) => { if (get().guns.includes(id)) set({ gun: id }); },
      buyBomb: (id) => { const s = get(), b = BOMBS.find((x) => x.id === id); if (!b || s.bombKinds.includes(id) || s.coins < b.price) return false; set({ coins: s.coins - b.price, bombKinds: [...s.bombKinds, id], bomb: id }); return true; },
      useBomb: (id) => { if (get().bombKinds.includes(id)) set({ bomb: id }); },
      upgrade: (id) => { const s = get(), lv = s.upgrades[id] ?? 0, c = upCost(lv); if (lv >= MAX_UP || s.coins < c) return false; set({ coins: s.coins - c, upgrades: { ...s.upgrades, [id]: lv + 1 } }); return true; },
      sawTutorial: () => set({ tutorial: true }),
      setAutoFire: (on) => set({ autoFire: on }),
    }),
    { name: "momoblobs-sirenstrike", version: 1, storage: createJSONStorage(() => localStorage) },
  ),
);
export function useSirenHydrated() {
  return useSyncExternalStore((cb) => useSiren.persist.onFinishHydration(cb), () => useSiren.persist.hasHydrated(), () => false);
}
