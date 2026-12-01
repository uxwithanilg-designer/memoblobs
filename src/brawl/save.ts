// Skybrawl Aces progress on this device: the stage and the round you're on (saved at the start of every round, so
// leave mid-stage and you come back to the same round), coins, lives, rockets and bombs, the planes, guns, rockets and
// bombs you own and the ones you fly with, the hangar upgrades, whether you've seen the controls, and a few totals.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { BOMBS, GUNS, MAX_UP, PLANES, ROCKETS, bombCap, rocketCap, upCost, type BombId, type GunId, type RocketId, type UpgradeId } from "./gear";

export const START_LIVES = 3, MAX_LIVES = 5;
interface BrawlSave {
  stage: number; round: number; coins: number; lives: number; rockets: number; bombs: number;
  plane: string; planes: string[]; gun: GunId; guns: GunId[]; rocket: RocketId; rocketKinds: RocketId[]; bomb: BombId; bombKinds: BombId[];
  upgrades: Record<UpgradeId, number>; tutorial: boolean; best: number; kills: number;
}
interface BrawlStore extends BrawlSave {
  setCoins: (n: number) => void; setLives: (n: number) => void; setAmmo: (r: number, b: number) => void; setKills: (n: number) => void;
  checkpoint: (stage: number, round: number) => void;
  buyPlane: (id: string) => boolean; flyPlane: (id: string) => void;
  buyGun: (id: GunId) => boolean; useGun: (id: GunId) => void;
  buyRocket: (id: RocketId) => boolean; useRocket: (id: RocketId) => void;
  buyBomb: (id: BombId) => boolean; useBomb: (id: BombId) => void;
  upgrade: (id: UpgradeId) => boolean; restock: () => boolean; sawTutorial: () => void;
}
const FRESH: BrawlSave = {
  stage: 1, round: 0, coins: 0, lives: START_LIVES, rockets: 6, bombs: 4,
  plane: "sparrow-0", planes: ["sparrow-0"], gun: "twin", guns: ["twin"], rocket: "pop", rocketKinds: ["pop"], bomb: "egg", bombKinds: ["egg"],
  upgrades: { armor: 0, engine: 0, guns: 0, rockets: 0, bombs: 0, magnet: 0, wingmen: 0 }, tutorial: false, best: 1, kills: 0,
};
export const RESTOCK_PRICE = 250;
export const useBrawl = create<BrawlStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      setLives: (n) => set({ lives: Math.max(1, Math.min(MAX_LIVES, n)) }),
      setAmmo: (r, b) => set({ rockets: Math.max(0, r), bombs: Math.max(0, b) }),
      setKills: (n) => set({ kills: Math.max(get().kills, n) }),
      checkpoint: (stage, round) => set((s) => ({ stage, round, best: Math.max(s.best, stage) })),
      buyPlane: (id) => { const s = get(), p = PLANES.find((x) => x.id === id); if (!p || s.planes.includes(id) || s.coins < p.price) return false; set({ coins: s.coins - p.price, planes: [...s.planes, id], plane: id }); return true; },
      flyPlane: (id) => { if (get().planes.includes(id)) set({ plane: id }); },
      buyGun: (id) => { const s = get(), g = GUNS.find((x) => x.id === id); if (!g || s.guns.includes(id) || s.coins < g.price) return false; set({ coins: s.coins - g.price, guns: [...s.guns, id], gun: id }); return true; },
      useGun: (id) => { if (get().guns.includes(id)) set({ gun: id }); },
      buyRocket: (id) => { const s = get(), g = ROCKETS.find((x) => x.id === id); if (!g || s.rocketKinds.includes(id) || s.coins < g.price) return false; set({ coins: s.coins - g.price, rocketKinds: [...s.rocketKinds, id], rocket: id }); return true; },
      useRocket: (id) => { if (get().rocketKinds.includes(id)) set({ rocket: id }); },
      buyBomb: (id) => { const s = get(), g = BOMBS.find((x) => x.id === id); if (!g || s.bombKinds.includes(id) || s.coins < g.price) return false; set({ coins: s.coins - g.price, bombKinds: [...s.bombKinds, id], bomb: id }); return true; },
      useBomb: (id) => { if (get().bombKinds.includes(id)) set({ bomb: id }); },
      upgrade: (id) => { const s = get(), lv = s.upgrades[id] ?? 0, c = upCost(lv); if (lv >= MAX_UP || s.coins < c) return false; set({ coins: s.coins - c, upgrades: { ...s.upgrades, [id]: lv + 1 } }); return true; },
      restock: () => { const s = get(); if (s.coins < RESTOCK_PRICE) return false; set({ coins: s.coins - RESTOCK_PRICE, rockets: rocketCap(s.upgrades.rockets), bombs: bombCap(s.upgrades.bombs) }); return true; },
      sawTutorial: () => set({ tutorial: true }),
    }),
    { name: "momoblobs-skybrawl", version: 1, storage: createJSONStorage(() => localStorage) },
  ),
);
export function useBrawlHydrated() {
  return useSyncExternalStore((cb) => useBrawl.persist.onFinishHydration(cb), () => useBrawl.persist.hasHydrated(), () => false);
}
