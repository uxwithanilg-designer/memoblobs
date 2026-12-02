// Stormblade Royale progress on this device: the stage and the round you're on (saved at the start of every round, so
// leave mid-stage and you come back to the same round, with your level in the stage), gold, lives, bombs, the
// champions, weapons and bombs you own and the ones you use, the upgrades, whether you've seen the controls, auto-attack,
// and a few totals.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { BOMBS, CHAMPS, MAX_UP, WEAPONS, bombCap, upCost, type BombId, type ChampId, type UpgradeId, type WeaponId } from "./gear";

export const START_LIVES = 3, MAX_LIVES = 5;
interface BladeSave {
  stage: number; round: number; level: number; coins: number; lives: number; bombs: number;
  champ: ChampId; champs: ChampId[]; weapon: WeaponId; weapons: WeaponId[]; bomb: BombId; bombKinds: BombId[];
  upgrades: Record<UpgradeId, number>; tutorial: boolean; autoAttack: boolean; best: number; kills: number; crowns: number;
}
interface BladeStore extends BladeSave {
  setCoins: (n: number) => void; setLives: (n: number) => void; setBombs: (n: number) => void; setKills: (n: number) => void; addCrown: () => void;
  checkpoint: (stage: number, round: number, level: number) => void;
  buyChamp: (id: ChampId) => boolean; useChamp: (id: ChampId) => void;
  buyWeapon: (id: WeaponId) => boolean; useWeapon: (id: WeaponId) => void;
  buyBomb: (id: BombId) => boolean; useBomb: (id: BombId) => void;
  upgrade: (id: UpgradeId) => boolean; restock: () => boolean; sawTutorial: () => void; setAutoAttack: (on: boolean) => void;
}
const FRESH: BladeSave = {
  stage: 1, round: 0, level: 1, coins: 0, lives: START_LIVES, bombs: 3,
  champ: "ember", champs: ["ember"], weapon: "broadsword", weapons: ["broadsword"], bomb: "firebomb", bombKinds: ["firebomb"],
  upgrades: { health: 0, damage: 0, speed: 0, armor: 0, special: 0, lifesteal: 0, magnet: 0, bombs: 0 }, tutorial: false, autoAttack: false, best: 1, kills: 0, crowns: 0,
};
export const RESTOCK_PRICE = 300;
export const useBlade = create<BladeStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      setLives: (n) => set({ lives: Math.max(1, Math.min(MAX_LIVES, n)) }),
      setBombs: (n) => set({ bombs: Math.max(0, n) }),
      setKills: (n) => set({ kills: Math.max(get().kills, n) }),
      addCrown: () => set({ crowns: get().crowns + 1 }),
      checkpoint: (stage, round, level) => set((s) => ({ stage, round, level, best: Math.max(s.best, stage) })),
      buyChamp: (id) => { const s = get(), c = CHAMPS.find((x) => x.id === id); if (!c || s.champs.includes(id) || s.coins < c.price) return false; set({ coins: s.coins - c.price, champs: [...s.champs, id], champ: id }); return true; },
      useChamp: (id) => { if (get().champs.includes(id)) set({ champ: id }); },
      buyWeapon: (id) => { const s = get(), w = WEAPONS.find((x) => x.id === id); if (!w || s.weapons.includes(id) || s.coins < w.price) return false; set({ coins: s.coins - w.price, weapons: [...s.weapons, id], weapon: id }); return true; },
      useWeapon: (id) => { if (get().weapons.includes(id)) set({ weapon: id }); },
      buyBomb: (id) => { const s = get(), b = BOMBS.find((x) => x.id === id); if (!b || s.bombKinds.includes(id) || s.coins < b.price) return false; set({ coins: s.coins - b.price, bombKinds: [...s.bombKinds, id], bomb: id }); return true; },
      useBomb: (id) => { if (get().bombKinds.includes(id)) set({ bomb: id }); },
      upgrade: (id) => { const s = get(), lv = s.upgrades[id] ?? 0, c = upCost(lv); if (lv >= MAX_UP || s.coins < c) return false; set({ coins: s.coins - c, upgrades: { ...s.upgrades, [id]: lv + 1 } }); return true; },
      restock: () => { const s = get(); if (s.coins < RESTOCK_PRICE) return false; set({ coins: s.coins - RESTOCK_PRICE, bombs: bombCap(s.upgrades.bombs) }); return true; },
      sawTutorial: () => set({ tutorial: true }),
      setAutoAttack: (on) => set({ autoAttack: on }),
    }),
    { name: "momoblobs-stormbladeroyale", version: 1, storage: createJSONStorage(() => localStorage) },
  ),
);
export function useBladeHydrated() {
  return useSyncExternalStore((cb) => useBlade.persist.onFinishHydration(cb), () => useBlade.persist.hasHydrated(), () => false);
}
