// Sinkhole Havoc progress on this device: the stage and the phase you're on (saved at the start of every phase, so
// leave mid-stage and you come back to the same phase), coins, lives, bombs, the skins, guns and bombs you own and the
// ones you use, the upgrades, whether you've seen the controls, auto-fire, and a few totals.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { BOMBS, GUNS, MAX_UP, SKINS, bombCap, upCost, type BombId, type GunId, type SkinId, type UpgradeId } from "./gear";

export const START_LIVES = 3, MAX_LIVES = 5;
interface SinkSave {
  stage: number; phase: number; coins: number; lives: number; bombs: number;
  skin: SkinId; skins: SkinId[]; gun: GunId; guns: GunId[]; bomb: BombId; bombKinds: BombId[];
  upgrades: Record<UpgradeId, number>; tutorial: boolean; autoFire: boolean; best: number; eaten: number; rivals: number; titans: number;
}
interface SinkStore extends SinkSave {
  setCoins: (n: number) => void; setLives: (n: number) => void; setBombs: (n: number) => void; addTotals: (eaten: number, rivals: number, titans: number) => void;
  checkpoint: (stage: number, phase: number) => void;
  buySkin: (id: SkinId) => boolean; useSkin: (id: SkinId) => void;
  buyGun: (id: GunId) => boolean; useGun: (id: GunId) => void;
  buyBomb: (id: BombId) => boolean; useBomb: (id: BombId) => void;
  upgrade: (id: UpgradeId) => boolean; restock: () => boolean; sawTutorial: () => void; setAutoFire: (on: boolean) => void;
}
const FRESH: SinkSave = {
  stage: 1, phase: 0, coins: 0, lives: START_LIVES, bombs: 3,
  skin: "mint", skins: ["mint"], gun: "spitter", guns: ["spitter"], bomb: "quake", bombKinds: ["quake"],
  upgrades: { start: 0, speed: 0, magnet: 0, power: 0, ammo: 0, bombs: 0, coins: 0, armor: 0 }, tutorial: false, autoFire: true, best: 1, eaten: 0, rivals: 0, titans: 0,
};
export const RESTOCK_PRICE = 250;
export const useSink = create<SinkStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      setLives: (n) => set({ lives: Math.max(1, Math.min(MAX_LIVES, n)) }),
      setBombs: (n) => set({ bombs: Math.max(0, n) }),
      addTotals: (e, r, t) => set((s) => ({ eaten: s.eaten + e, rivals: s.rivals + r, titans: s.titans + t })),
      checkpoint: (stage, phase) => set((s) => ({ stage, phase, best: Math.max(s.best, stage) })),
      buySkin: (id) => { const s = get(), k = SKINS.find((x) => x.id === id); if (!k || s.skins.includes(id) || s.coins < k.price) return false; set({ coins: s.coins - k.price, skins: [...s.skins, id], skin: id }); return true; },
      useSkin: (id) => { if (get().skins.includes(id)) set({ skin: id }); },
      buyGun: (id) => { const s = get(), g = GUNS.find((x) => x.id === id); if (!g || s.guns.includes(id) || s.coins < g.price) return false; set({ coins: s.coins - g.price, guns: [...s.guns, id], gun: id }); return true; },
      useGun: (id) => { if (get().guns.includes(id)) set({ gun: id }); },
      buyBomb: (id) => { const s = get(), b = BOMBS.find((x) => x.id === id); if (!b || s.bombKinds.includes(id) || s.coins < b.price) return false; set({ coins: s.coins - b.price, bombKinds: [...s.bombKinds, id], bomb: id }); return true; },
      useBomb: (id) => { if (get().bombKinds.includes(id)) set({ bomb: id }); },
      upgrade: (id) => { const s = get(), lv = s.upgrades[id] ?? 0, c = upCost(lv); if (lv >= MAX_UP || s.coins < c) return false; set({ coins: s.coins - c, upgrades: { ...s.upgrades, [id]: lv + 1 } }); return true; },
      restock: () => { const s = get(); if (s.coins < RESTOCK_PRICE) return false; set({ coins: s.coins - RESTOCK_PRICE, bombs: bombCap(s.upgrades.bombs) }); return true; },
      sawTutorial: () => set({ tutorial: true }),
      setAutoFire: (on) => set({ autoFire: on }),
    }),
    { name: "momoblobs-sinkholehavoc", version: 1, storage: createJSONStorage(() => localStorage) },
  ),
);
export function useSinkHydrated() {
  return useSyncExternalStore((cb) => useSink.persist.onFinishHydration(cb), () => useSink.persist.hasHydrated(), () => false);
}
