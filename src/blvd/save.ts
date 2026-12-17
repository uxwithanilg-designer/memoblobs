// Boulevard Blitz progress on this device: the stage and the job (phase) you're on — saved at the start of every job,
// so leave mid-stage and you come back to the same job — coins, lives, the buses, roof guns and bombs you own and use,
// the upgrades, the controls you've seen, auto-fire, and a few totals (pirates wrecked, bosses beaten, passengers).
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { BOMBS, GUNS, MAX_UP, CARS, upCost, type BombId, type CarId, type GunId, type UpgradeId } from "./gear";

export const START_LIVES = 3, MAX_LIVES = 6;
interface RrSave {
  stage: number; phase: number; coins: number; lives: number;
  bus: CarId; buses: CarId[]; gun: GunId; guns: GunId[]; bomb: BombId; bombKinds: BombId[];
  upgrades: Record<UpgradeId, number>; tutorial: boolean; autoFire: boolean; best: number; takedowns: number; bosses: number; secs: number; stolen: number;
}
interface RrStore extends RrSave {
  setCoins: (n: number) => void; setLives: (n: number) => void; addTotals: (takedowns: number, bosses: number, secs: number, stolen: number) => void;
  checkpoint: (stage: number, phase: number) => void;
  buyCar: (id: CarId) => boolean; useCar: (id: CarId) => void;
  buyGun: (id: GunId) => boolean; useGun: (id: GunId) => void;
  buyBomb: (id: BombId) => boolean; useBomb: (id: BombId) => void;
  upgrade: (id: UpgradeId) => boolean; sawTutorial: () => void; setAutoFire: (on: boolean) => void;
}
const FRESH: RrSave = {
  stage: 1, phase: 0, coins: 0, lives: START_LIVES,
  bus: "coupe", buses: ["coupe"], gun: "pistol", guns: ["pistol"], bomb: "grenade", bombKinds: ["grenade", "sticky"],
  upgrades: { armor: 0, engine: 0, nitro: 0, power: 0, rate: 0, belt: 0, magnet: 0, luck: 0 }, tutorial: false, autoFire: true, best: 1, takedowns: 0, bosses: 0, secs: 0, stolen: 0,
};
export const useBb = create<RrStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      setLives: (n) => set({ lives: Math.max(1, Math.min(MAX_LIVES, n)) }),
      addTotals: (t, b, s, st) => set((x) => ({ takedowns: x.takedowns + t, bosses: x.bosses + b, secs: x.secs + s, stolen: x.stolen + st })),
      checkpoint: (stage, phase) => set((s) => ({ stage, phase, best: Math.max(s.best, stage) })),
      buyCar: (id) => { const s = get(), o = CARS.find((x) => x.id === id); if (!o || s.buses.includes(id) || s.coins < o.price) return false; set({ coins: s.coins - o.price, buses: [...s.buses, id], bus: id }); return true; },
      useCar: (id) => { if (get().buses.includes(id)) set({ bus: id }); },
      buyGun: (id) => { const s = get(), g = GUNS.find((x) => x.id === id); if (!g || s.guns.includes(id) || s.coins < g.price) return false; set({ coins: s.coins - g.price, guns: [...s.guns, id], gun: id }); return true; },
      useGun: (id) => { if (get().guns.includes(id)) set({ gun: id }); },
      buyBomb: (id) => { const s = get(), b = BOMBS.find((x) => x.id === id); if (!b || s.bombKinds.includes(id) || s.coins < b.price) return false; set({ coins: s.coins - b.price, bombKinds: [...s.bombKinds, id], bomb: id }); return true; },
      useBomb: (id) => { if (get().bombKinds.includes(id)) set({ bomb: id }); },
      upgrade: (id) => { const s = get(), lv = s.upgrades[id] ?? 0, c = upCost(lv); if (lv >= MAX_UP || s.coins < c) return false; set({ coins: s.coins - c, upgrades: { ...s.upgrades, [id]: lv + 1 } }); return true; },
      sawTutorial: () => set({ tutorial: true }),
      setAutoFire: (on) => set({ autoFire: on }),
    }),
    { name: "momoblobs-boulevardblitz", version: 1, storage: createJSONStorage(() => localStorage) },
  ),
);
export function useRrHydrated() {
  return useSyncExternalStore((cb) => useBb.persist.onFinishHydration(cb), () => useBb.persist.hasHydrated(), () => false);
}
