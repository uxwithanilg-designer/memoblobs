// Stickman Cube Hunter progress on this device: the stage and the zone you're on (saved at the start of every zone, so
// leave mid-stage and you come back to the same zone), coins, lives, bombs, the heroes, guns and bombs you own and the
// ones you use, the upgrades, whether you've seen the controls, auto-fire, and a few totals.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { BOMBS, GUNS, HEROES, MAX_UP, bombCap, upCost, type BombId, type GunId, type UpgradeId } from "./gear";

export const START_LIVES = 3, MAX_LIVES = 5;
interface HuntSave {
  stage: number; zone: number; coins: number; lives: number; bombs: number;
  hero: string; heroes: string[]; gun: GunId; guns: GunId[]; bomb: BombId; bombKinds: BombId[];
  upgrades: Record<UpgradeId, number>; tutorial: boolean; autoFire: boolean; best: number; kills: number;
}
interface HuntStore extends HuntSave {
  setCoins: (n: number) => void; setLives: (n: number) => void; setBombs: (n: number) => void; setKills: (n: number) => void;
  checkpoint: (stage: number, zone: number) => void;
  buyHero: (id: string) => boolean; useHero: (id: string) => void;
  buyGun: (id: GunId) => boolean; useGun: (id: GunId) => void;
  buyBomb: (id: BombId) => boolean; useBomb: (id: BombId) => void;
  upgrade: (id: UpgradeId) => boolean; restock: () => boolean; sawTutorial: () => void; setAutoFire: (on: boolean) => void;
}
const FRESH: HuntSave = {
  stage: 1, zone: 0, coins: 0, lives: START_LIVES, bombs: 3,
  hero: "blaze", heroes: ["blaze"], gun: "pistol", guns: ["pistol"], bomb: "grenade", bombKinds: ["grenade"],
  upgrades: { health: 0, damage: 0, rate: 0, clip: 0, fuel: 0, armor: 0, magnet: 0, bombs: 0 }, tutorial: false, autoFire: false, best: 1, kills: 0,
};
export const RESTOCK_PRICE = 300;
export const useHunt = create<HuntStore>()(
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
      buyGun: (id) => { const s = get(), g = GUNS.find((x) => x.id === id); if (!g || s.guns.includes(id) || s.coins < g.price) return false; set({ coins: s.coins - g.price, guns: [...s.guns, id], gun: id }); return true; },
      useGun: (id) => { if (get().guns.includes(id)) set({ gun: id }); },
      buyBomb: (id) => { const s = get(), b = BOMBS.find((x) => x.id === id); if (!b || s.bombKinds.includes(id) || s.coins < b.price) return false; set({ coins: s.coins - b.price, bombKinds: [...s.bombKinds, id], bomb: id }); return true; },
      useBomb: (id) => { if (get().bombKinds.includes(id)) set({ bomb: id }); },
      upgrade: (id) => { const s = get(), lv = s.upgrades[id] ?? 0, c = upCost(lv); if (lv >= MAX_UP || s.coins < c) return false; set({ coins: s.coins - c, upgrades: { ...s.upgrades, [id]: lv + 1 } }); return true; },
      restock: () => { const s = get(); if (s.coins < RESTOCK_PRICE) return false; set({ coins: s.coins - RESTOCK_PRICE, bombs: bombCap(s.upgrades.bombs) }); return true; },
      sawTutorial: () => set({ tutorial: true }),
      setAutoFire: (on) => set({ autoFire: on }),
    }),
    { name: "momoblobs-stickcubehunter", version: 1, storage: createJSONStorage(() => localStorage) },
  ),
);
export function useHuntHydrated() {
  return useSyncExternalStore((cb) => useHunt.persist.onFinishHydration(cb), () => useHunt.persist.hasHydrated(), () => false);
}
