// Jetstorm Squadron progress on this device: the operation and the phase you're on (saved at the start of every
// phase, so leave mid-operation and you come back to the same phase), coins, lives, missiles and bombs in the racks,
// the jets, guns, missiles and bombs you own and the ones you fly with, the hangar upgrades, whether you've seen the
// controls, and a few totals.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { JETS } from "./art/craft";
import { BOMBS, GUNS, MAX_UP, MISSILES, bombCap, missileCap, upCost, type BombId, type GunId, type MissileId, type UpgradeId } from "./gear";

export const START_LIVES = 3, MAX_LIVES = 5;
interface JetSave {
  stage: number; phase: number; coins: number; lives: number; missiles: number; bombs: number;
  jet: string; jets: string[]; gun: GunId; guns: GunId[]; missile: MissileId; missileKinds: MissileId[]; bomb: BombId; bombKinds: BombId[];
  upgrades: Record<UpgradeId, number>; tutorial: boolean; stages: number; best: number;
}
interface JetStore extends JetSave {
  setCoins: (n: number) => void; setLives: (n: number) => void; setAmmo: (m: number, b: number) => void;
  checkpoint: (stage: number, phase: number) => void;
  buyJet: (id: string) => boolean; flyJet: (id: string) => void;
  buyGun: (id: GunId) => boolean; useGun: (id: GunId) => void;
  buyMissile: (id: MissileId) => boolean; useMissile: (id: MissileId) => void;
  buyBomb: (id: BombId) => boolean; useBomb: (id: BombId) => void;
  upgrade: (id: UpgradeId) => boolean; restock: () => boolean; sawTutorial: () => void;
}
const FRESH: JetSave = {
  stage: 1, phase: 0, coins: 0, lives: START_LIVES, missiles: 8, bombs: 6,
  jet: "kestrel", jets: ["kestrel"], gun: "twin", guns: ["twin"], missile: "seeker", missileKinds: ["seeker"], bomb: "iron", bombKinds: ["iron"],
  upgrades: { armor: 0, engine: 0, missiles: 0, bombs: 0, magnet: 0, wings: 0 }, tutorial: false, stages: 0, best: 1,
};
export const RESTOCK_PRICE = 400;
export const useJet = create<JetStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      setLives: (n) => set({ lives: Math.max(1, Math.min(MAX_LIVES, n)) }),
      setAmmo: (m, b) => set({ missiles: Math.max(0, m), bombs: Math.max(0, b) }),
      checkpoint: (stage, phase) => set((s) => ({ stage, phase, stages: stage > s.stage ? s.stages + (stage - s.stage) : s.stages, best: Math.max(s.best, stage) })),
      buyJet: (id) => { const s = get(), j = JETS.find((x) => x.id === id); if (!j || s.jets.includes(id) || s.coins < j.price) return false; set({ coins: s.coins - j.price, jets: [...s.jets, id], jet: id }); return true; },
      flyJet: (id) => { if (get().jets.includes(id)) set({ jet: id }); },
      buyGun: (id) => { const s = get(), g = GUNS.find((x) => x.id === id); if (!g || s.guns.includes(id) || s.coins < g.price) return false; set({ coins: s.coins - g.price, guns: [...s.guns, id], gun: id }); return true; },
      useGun: (id) => { if (get().guns.includes(id)) set({ gun: id }); },
      buyMissile: (id) => { const s = get(), g = MISSILES.find((x) => x.id === id); if (!g || s.missileKinds.includes(id) || s.coins < g.price) return false; set({ coins: s.coins - g.price, missileKinds: [...s.missileKinds, id], missile: id }); return true; },
      useMissile: (id) => { if (get().missileKinds.includes(id)) set({ missile: id }); },
      buyBomb: (id) => { const s = get(), g = BOMBS.find((x) => x.id === id); if (!g || s.bombKinds.includes(id) || s.coins < g.price) return false; set({ coins: s.coins - g.price, bombKinds: [...s.bombKinds, id], bomb: id }); return true; },
      useBomb: (id) => { if (get().bombKinds.includes(id)) set({ bomb: id }); },
      upgrade: (id) => { const s = get(), lv = s.upgrades[id] ?? 0, c = upCost(lv); if (lv >= MAX_UP || s.coins < c) return false; set({ coins: s.coins - c, upgrades: { ...s.upgrades, [id]: lv + 1 } }); return true; },
      restock: () => { const s = get(); if (s.coins < RESTOCK_PRICE) return false; set({ coins: s.coins - RESTOCK_PRICE, missiles: missileCap(s.upgrades.missiles), bombs: bombCap(s.upgrades.bombs) }); return true; },
      sawTutorial: () => set({ tutorial: true }),
    }),
    { name: "momoblobs-jetstorm", version: 1, storage: createJSONStorage(() => localStorage) },
  ),
);
export function useJetHydrated() {
  return useSyncExternalStore((cb) => useJet.persist.onFinishHydration(cb), () => useJet.persist.hasHydrated(), () => false);
}
