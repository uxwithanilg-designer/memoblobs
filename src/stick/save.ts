// Stickman Neonstrike progress on this device: the stage and the zone you're on (saved at the start of every zone, so
// leave mid-stage and you come back to the same zone), gems, lives, special charges, the heroes, blades, guns and
// specials you own and the ones you use, the upgrades, whether you've seen the controls, and a few totals.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { BLADES, GUNS, HEROES, MAX_UP, SPECIALS, bombCap, upCost, type BladeId, type GunId, type SpecialId, type UpgradeId } from "./gear";

export const START_LIVES = 3, MAX_LIVES = 5;
interface StickSave {
  stage: number; zone: number; coins: number; lives: number; bombs: number;
  hero: string; heroes: string[]; blade: BladeId; blades: BladeId[]; gun: GunId; guns: GunId[]; special: SpecialId; specials: SpecialId[];
  upgrades: Record<UpgradeId, number>; tutorial: boolean; best: number; kills: number;
}
interface StickStore extends StickSave {
  setCoins: (n: number) => void; setLives: (n: number) => void; setBombs: (n: number) => void; setKills: (n: number) => void;
  checkpoint: (stage: number, zone: number) => void;
  buyHero: (id: string) => boolean; useHero: (id: string) => void;
  buyBlade: (id: BladeId) => boolean; useBlade: (id: BladeId) => void;
  buyGun: (id: GunId) => boolean; useGun: (id: GunId) => void;
  buySpecial: (id: SpecialId) => boolean; useSpecial: (id: SpecialId) => void;
  upgrade: (id: UpgradeId) => boolean; restock: () => boolean; sawTutorial: () => void;
}
const FRESH: StickSave = {
  stage: 1, zone: 0, coins: 0, lives: START_LIVES, bombs: 3,
  hero: "nova", heroes: ["nova"], blade: "katana", blades: ["katana"], gun: "blaster", guns: ["blaster"], special: "grenade", specials: ["grenade"],
  upgrades: { health: 0, blade: 0, gun: 0, rate: 0, armor: 0, magnet: 0, special: 0 }, tutorial: false, best: 1, kills: 0,
};
export const RESTOCK_PRICE = 250;
export const useStick = create<StickStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      setLives: (n) => set({ lives: Math.max(1, Math.min(MAX_LIVES, n)) }),
      setBombs: (n) => set({ bombs: Math.max(0, n) }),
      setKills: (n) => set({ kills: Math.max(get().kills, n) }),
      checkpoint: (stage, zone) => set((s) => ({ stage, zone, best: Math.max(s.best, stage) })),
      buyHero: (id) => { const s = get(), h = HEROES.find((x) => x.id === id); if (!h || s.heroes.includes(id) || s.coins < h.price) return false; set({ coins: s.coins - h.price, heroes: [...s.heroes, id], hero: id }); return true; },
      useHero: (id) => { if (get().heroes.includes(id)) set({ hero: id }); },
      buyBlade: (id) => { const s = get(), b = BLADES.find((x) => x.id === id); if (!b || s.blades.includes(id) || s.coins < b.price) return false; set({ coins: s.coins - b.price, blades: [...s.blades, id], blade: id }); return true; },
      useBlade: (id) => { if (get().blades.includes(id)) set({ blade: id }); },
      buyGun: (id) => { const s = get(), g = GUNS.find((x) => x.id === id); if (!g || s.guns.includes(id) || s.coins < g.price) return false; set({ coins: s.coins - g.price, guns: [...s.guns, id], gun: id }); return true; },
      useGun: (id) => { if (get().guns.includes(id)) set({ gun: id }); },
      buySpecial: (id) => { const s = get(), g = SPECIALS.find((x) => x.id === id); if (!g || s.specials.includes(id) || s.coins < g.price) return false; set({ coins: s.coins - g.price, specials: [...s.specials, id], special: id }); return true; },
      useSpecial: (id) => { if (get().specials.includes(id)) set({ special: id }); },
      upgrade: (id) => { const s = get(), lv = s.upgrades[id] ?? 0, c = upCost(lv); if (lv >= MAX_UP || s.coins < c) return false; set({ coins: s.coins - c, upgrades: { ...s.upgrades, [id]: lv + 1 } }); return true; },
      restock: () => { const s = get(); if (s.coins < RESTOCK_PRICE) return false; set({ coins: s.coins - RESTOCK_PRICE, bombs: bombCap(s.upgrades.special) }); return true; },
      sawTutorial: () => set({ tutorial: true }),
    }),
    { name: "momoblobs-stickneonstrike", version: 1, storage: createJSONStorage(() => localStorage) },
  ),
);
export function useStickHydrated() {
  return useSyncExternalStore((cb) => useStick.persist.onFinishHydration(cb), () => useStick.persist.hasHydrated(), () => false);
}
