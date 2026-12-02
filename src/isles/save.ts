// Throttle Isles progress on this device: the stage you're on and the section you got to (leave in the middle and come
// back to the same section), coins, the garage upgrades, which riders and bikes you have and which you ride, a few
// totals (stars, tricks, bosses, crashes) and the play settings (cinematic cameras, auto-throttle on phones).
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { BIKES, NO_LEVELS, RIDERS, UPGRADES, upgradeCost, type BikeId, type Levels, type RiderId, type UpgradeId } from "./gear";

export interface RunProgress { stage: number; section: number }
interface IslesSave {
  stage: number; prog: RunProgress | null;
  coins: number; levels: Levels; rider: RiderId; riders: RiderId[]; bike: BikeId; bikes: BikeId[];
  cleared: number; best: number; stars: number; tricks: number; bosses: number; crashes: number;
  seenHelp: boolean; cine: boolean; autoGas: boolean;
}
interface IslesStore extends IslesSave {
  setCoins: (n: number) => void;
  setProgress: (p: RunProgress) => void;
  clear: (stage: number, stars: number, tricks: number, boss: boolean) => void;
  crashed: () => void;
  upgrade: (u: UpgradeId) => boolean;
  buyRider: (id: RiderId) => boolean; pickRider: (id: RiderId) => void;
  buyBike: (id: BikeId) => boolean; pickBike: (id: BikeId) => void;
  sawHelp: () => void; setCine: (on: boolean) => void; setAutoGas: (on: boolean) => void;
}
const FRESH: IslesSave = {
  stage: 1, prog: null, coins: 0, levels: { ...NO_LEVELS }, rider: "dash", riders: ["dash"], bike: "dirt", bikes: ["dirt"],
  cleared: 0, best: 0, stars: 0, tricks: 0, bosses: 0, crashes: 0, seenHelp: false, cine: true, autoGas: true,
};
/** riders and bikes that join by themselves once you reach their stage */
const joinedRiders = (stage: number, have: RiderId[]) => { const out = [...have]; for (const r of RIDERS) if (r.unlockAt <= stage && !out.includes(r.id)) out.push(r.id); return out; };
const joinedBikes = (stage: number, have: BikeId[]) => { const out = [...have]; for (const b of BIKES) if (b.unlockAt <= stage && !out.includes(b.id)) out.push(b.id); return out; };

export const useIsles = create<IslesStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      setProgress: (p) => set({ prog: { ...p } }),
      clear: (stage, stars, tricks, boss) => set((s) => {
        const next = Math.max(s.stage, stage + 1);
        return {
          stage: next, prog: null, riders: joinedRiders(next, s.riders), bikes: joinedBikes(next, s.bikes),
          cleared: s.cleared + (stage >= s.stage ? 1 : 0), best: Math.max(s.best, stage),
          stars: s.stars + stars, tricks: s.tricks + tricks, bosses: s.bosses + (boss ? 1 : 0),
        };
      }),
      crashed: () => set((s) => ({ crashes: s.crashes + 1 })),
      upgrade: (u) => {
        const s = get(), lv = s.levels[u], max = UPGRADES.find((x) => x.id === u)!.max;
        if (lv >= max) return false;
        const cost = upgradeCost(u, lv);
        if (s.coins < cost) return false;
        set({ coins: s.coins - cost, levels: { ...s.levels, [u]: lv + 1 } });
        return true;
      },
      buyRider: (id) => { const s = get(), r = RIDERS.find((x) => x.id === id); if (!r || s.riders.includes(id) || s.coins < r.price) return false; set({ coins: s.coins - r.price, riders: [...s.riders, id], rider: id }); return true; },
      pickRider: (id) => { if (get().riders.includes(id)) set({ rider: id }); },
      buyBike: (id) => { const s = get(), b = BIKES.find((x) => x.id === id); if (!b || s.bikes.includes(id) || s.coins < b.price) return false; set({ coins: s.coins - b.price, bikes: [...s.bikes, id], bike: id }); return true; },
      pickBike: (id) => { if (get().bikes.includes(id)) set({ bike: id }); },
      sawHelp: () => set({ seenHelp: true }),
      setCine: (on) => set({ cine: on }),
      setAutoGas: (on) => set({ autoGas: on }),
    }),
    {
      name: "momoblobs-isles", version: 1, storage: createJSONStorage(() => localStorage),
      onRehydrateStorage: () => (s) => { if (s) { s.riders = joinedRiders(s.stage, s.riders ?? ["dash"]); s.bikes = joinedBikes(s.stage, s.bikes ?? ["dirt"]); } },
    },
  ),
);
export function useIslesHydrated() {
  return useSyncExternalStore((cb) => useIsles.persist.onFinishHydration(cb), () => useIsles.persist.hasHydrated(), () => false);
}
