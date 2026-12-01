// Horde Breakers progress on this device: the stage and the sector you're on (saved at the start of every sector, so
// leave mid-stage and you come back to the same sector), coins, lives, special bombs, the leaders, guns and special
// weapons you own and the ones you use, the upgrades, whether you've seen the controls, and a few totals.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { GUNS, HEROES, MAX_UP, SPECIALS, bombCap, upCost, type GunId, type SpecialId, type UpgradeId } from "./gear";

export const START_LIVES = 3, MAX_LIVES = 5;
interface HordeSave {
  stage: number; sector: number; coins: number; lives: number; bombs: number;
  hero: string; heroes: string[]; gun: GunId; guns: GunId[]; special: SpecialId; specials: SpecialId[];
  upgrades: Record<UpgradeId, number>; tutorial: boolean; best: number; kills: number;
}
interface HordeStore extends HordeSave {
  setCoins: (n: number) => void; setLives: (n: number) => void; setBombs: (n: number) => void; setKills: (n: number) => void;
  checkpoint: (stage: number, sector: number) => void;
  buyHero: (id: string) => boolean; useHero: (id: string) => void;
  buyGun: (id: GunId) => boolean; useGun: (id: GunId) => void;
  buySpecial: (id: SpecialId) => boolean; useSpecial: (id: SpecialId) => void;
  upgrade: (id: UpgradeId) => boolean; restock: () => boolean; sawTutorial: () => void;
}
const FRESH: HordeSave = {
  stage: 1, sector: 0, coins: 0, lives: START_LIVES, bombs: 3,
  hero: "ray", heroes: ["ray"], gun: "rifle", guns: ["rifle"], special: "grenade", specials: ["grenade"],
  upgrades: { squad: 0, armor: 0, firepower: 0, rate: 0, bombs: 0, magnet: 0, medic: 0 }, tutorial: false, best: 1, kills: 0,
};
export const RESTOCK_PRICE = 200;
export const useHorde = create<HordeStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      setLives: (n) => set({ lives: Math.max(1, Math.min(MAX_LIVES, n)) }),
      setBombs: (n) => set({ bombs: Math.max(0, n) }),
      setKills: (n) => set({ kills: Math.max(get().kills, n) }),
      checkpoint: (stage, sector) => set((s) => ({ stage, sector, best: Math.max(s.best, stage) })),
      buyHero: (id) => { const s = get(), h = HEROES.find((x) => x.id === id); if (!h || s.heroes.includes(id) || s.coins < h.price) return false; set({ coins: s.coins - h.price, heroes: [...s.heroes, id], hero: id }); return true; },
      useHero: (id) => { if (get().heroes.includes(id)) set({ hero: id }); },
      buyGun: (id) => { const s = get(), g = GUNS.find((x) => x.id === id); if (!g || s.guns.includes(id) || s.coins < g.price) return false; set({ coins: s.coins - g.price, guns: [...s.guns, id], gun: id }); return true; },
      useGun: (id) => { if (get().guns.includes(id)) set({ gun: id }); },
      buySpecial: (id) => { const s = get(), g = SPECIALS.find((x) => x.id === id); if (!g || s.specials.includes(id) || s.coins < g.price) return false; set({ coins: s.coins - g.price, specials: [...s.specials, id], special: id }); return true; },
      useSpecial: (id) => { if (get().specials.includes(id)) set({ special: id }); },
      upgrade: (id) => { const s = get(), lv = s.upgrades[id] ?? 0, c = upCost(lv); if (lv >= MAX_UP || s.coins < c) return false; set({ coins: s.coins - c, upgrades: { ...s.upgrades, [id]: lv + 1 } }); return true; },
      restock: () => { const s = get(); if (s.coins < RESTOCK_PRICE) return false; set({ coins: s.coins - RESTOCK_PRICE, bombs: bombCap(s.upgrades.bombs) }); return true; },
      sawTutorial: () => set({ tutorial: true }),
    }),
    { name: "momoblobs-hordebreakers", version: 1, storage: createJSONStorage(() => localStorage) },
  ),
);
export function useHordeHydrated() {
  return useSyncExternalStore((cb) => useHorde.persist.onFinishHydration(cb), () => useHorde.persist.hasHydrated(), () => false);
}
