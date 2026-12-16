// Cliffhanger Coach progress on this device: the stage and the leg you're on (saved at the start of every leg, so
// leave mid-stage and you come back to the same leg), coins, hearts, the coaches, turrets and bombs you own and use,
// the upgrades, auto-fire and auto-gas, the tutorial and a few totals.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { BOMBS, COACHES, GUNS, MAX_UP, upCost, type BombId, type CoachId, type GunId, type UpgradeId } from "./gear";

export const START_LIVES = 3, MAX_LIVES = 6;
interface CoachSave {
  stage: number; leg: number; coins: number; lives: number;
  coach: CoachId; coaches: CoachId[]; gun: GunId; guns: GunId[]; bomb: BombId; bombKinds: BombId[];
  upgrades: Record<UpgradeId, number>; tutorial: boolean; autoFire: boolean; autoGas: boolean; best: number;
  delivered: number; dropped: number; km: number; bosses: number; secs: number;
}
interface CoachStore extends CoachSave {
  setCoins: (n: number) => void; setLives: (n: number) => void; addTotals: (delivered: number, dropped: number, km: number, bosses: number, secs: number) => void;
  checkpoint: (stage: number, leg: number) => void;
  buyCoach: (id: CoachId) => boolean; useCoach: (id: CoachId) => void;
  buyGun: (id: GunId) => boolean; useGun: (id: GunId) => void;
  buyBomb: (id: BombId) => boolean; useBomb: (id: BombId) => void;
  upgrade: (id: UpgradeId) => boolean; sawTutorial: () => void; setAutoFire: (on: boolean) => void; setAutoGas: (on: boolean) => void;
}
const FRESH: CoachSave = {
  stage: 1, leg: 0, coins: 0, lives: START_LIVES,
  coach: "sunny", coaches: ["sunny"], gun: "pop", guns: ["pop"], bomb: "banana", bombKinds: ["banana", "boom"],
  upgrades: { grip: 0, springs: 0, engine: 0, brakes: 0, armor: 0, power: 0, magnet: 0, luck: 0 }, tutorial: false, autoFire: true, autoGas: false, best: 1,
  delivered: 0, dropped: 0, km: 0, bosses: 0, secs: 0,
};
export const useCoach = create<CoachStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      setLives: (n) => set({ lives: Math.max(1, Math.min(MAX_LIVES, n)) }),
      addTotals: (dl, dr, km, b, s) => set((x) => ({ delivered: x.delivered + dl, dropped: x.dropped + dr, km: x.km + km, bosses: x.bosses + b, secs: x.secs + s })),
      checkpoint: (stage, leg) => set((s) => ({ stage, leg, best: Math.max(s.best, stage) })),
      buyCoach: (id) => { const s = get(), c = COACHES.find((x) => x.id === id); if (!c || s.coaches.includes(id) || s.coins < c.price) return false; set({ coins: s.coins - c.price, coaches: [...s.coaches, id], coach: id }); return true; },
      useCoach: (id) => { if (get().coaches.includes(id)) set({ coach: id }); },
      buyGun: (id) => { const s = get(), g = GUNS.find((x) => x.id === id); if (!g || s.guns.includes(id) || s.coins < g.price) return false; set({ coins: s.coins - g.price, guns: [...s.guns, id], gun: id }); return true; },
      useGun: (id) => { if (get().guns.includes(id)) set({ gun: id }); },
      buyBomb: (id) => { const s = get(), b = BOMBS.find((x) => x.id === id); if (!b || s.bombKinds.includes(id) || s.coins < b.price) return false; set({ coins: s.coins - b.price, bombKinds: [...s.bombKinds, id], bomb: id }); return true; },
      useBomb: (id) => { if (get().bombKinds.includes(id)) set({ bomb: id }); },
      upgrade: (id) => { const s = get(), lv = s.upgrades[id] ?? 0, c = upCost(lv); if (lv >= MAX_UP || s.coins < c) return false; set({ coins: s.coins - c, upgrades: { ...s.upgrades, [id]: lv + 1 } }); return true; },
      sawTutorial: () => set({ tutorial: true }),
      setAutoFire: (on) => set({ autoFire: on }),
      setAutoGas: (on) => set({ autoGas: on }),
    }),
    { name: "momoblobs-cliffhanger", version: 1, storage: createJSONStorage(() => localStorage) },
  ),
);
export function useCoachHydrated() {
  return useSyncExternalStore((cb) => useCoach.persist.onFinishHydration(cb), () => useCoach.persist.hasHydrated(), () => false);
}
