// Getaway Gunner progress on this device: the stage you're on and the section you reached (leave in the middle and
// come back: you start at that section's checkpoint, with your grenades and any power weapon you had), coins, the
// Garage upgrades, which of the crew and which rides you have and use, a few totals, and the play settings (auto-fire,
// aim speed, kill cams).
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { CREW, NO_LEVELS, RIDES, UPGRADES, upgradeCost, type Levels, type PowerId, type UpgradeId } from "./gear";
import type { CrewId } from "./people";
import type { RideId } from "./cars";

export interface RunProgress { stage: number; section: number; grenades: number; power: { id: PowerId; ammo: number } | null }
interface GgSave {
  stage: number; prog: RunProgress | null;
  coins: number; levels: Levels; crew: CrewId; crews: CrewId[]; ride: RideId; rides: RideId[];
  cleared: number; best: number; kills: number; bosses: number; freed: number;
  seenHelp: boolean; autoFire: boolean; sens: number; killCam: boolean;
}
interface GgStore extends GgSave {
  setCoins: (n: number) => void;
  setProgress: (p: RunProgress) => void;
  clear: (stage: number, kills: number, freed: number, boss: boolean) => void;
  addKills: (n: number) => void;
  upgrade: (u: UpgradeId) => boolean;
  buyCrew: (id: CrewId) => boolean; pickCrew: (id: CrewId) => void;
  buyRide: (id: RideId) => boolean; pickRide: (id: RideId) => void;
  sawHelp: () => void; setAutoFire: (on: boolean) => void; setSens: (v: number) => void; setKillCam: (on: boolean) => void;
  goTo: (stage: number) => void;
}
const FRESH: GgSave = {
  stage: 1, prog: null, coins: 0, levels: { ...NO_LEVELS }, crew: "ace", crews: ["ace"], ride: "pickup", rides: ["pickup"],
  cleared: 0, best: 0, kills: 0, bosses: 0, freed: 0, seenHelp: false, autoFire: true, sens: 1, killCam: true,
};
/** crew and rides that join by themselves once you reach their stage */
const joinedCrew = (stage: number, have: CrewId[]) => { const out = [...have]; for (const c of CREW) if (c.unlockAt <= stage && !out.includes(c.id)) out.push(c.id); return out; };
const joinedRides = (stage: number, have: RideId[]) => { const out = [...have]; for (const r of RIDES) if (r.unlockAt <= stage && !out.includes(r.id)) out.push(r.id); return out; };

export const useGg = create<GgStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      setProgress: (p) => set({ prog: { ...p, power: p.power ? { ...p.power } : null } }),
      clear: (stage, kills, freed, boss) => set((s) => {
        const next = Math.max(s.stage, stage + 1);
        return {
          stage: next, prog: null, crews: joinedCrew(next, s.crews), rides: joinedRides(next, s.rides),
          cleared: s.cleared + (stage >= s.stage ? 1 : 0), best: Math.max(s.best, stage),
          kills: s.kills + kills, freed: s.freed + freed, bosses: s.bosses + (boss ? 1 : 0),
        };
      }),
      addKills: (n) => set((s) => ({ kills: s.kills + n })),
      upgrade: (u) => {
        const s = get(), lv = s.levels[u], max = UPGRADES.find((x) => x.id === u)!.max;
        if (lv >= max) return false;
        const cost = upgradeCost(u, lv);
        if (s.coins < cost) return false;
        set({ coins: s.coins - cost, levels: { ...s.levels, [u]: lv + 1 } });
        return true;
      },
      buyCrew: (id) => { const s = get(), c = CREW.find((x) => x.id === id); if (!c || s.crews.includes(id) || s.coins < c.price) return false; set({ coins: s.coins - c.price, crews: [...s.crews, id], crew: id }); return true; },
      pickCrew: (id) => { if (get().crews.includes(id)) set({ crew: id }); },
      buyRide: (id) => { const s = get(), r = RIDES.find((x) => x.id === id); if (!r || s.rides.includes(id) || s.coins < r.price) return false; set({ coins: s.coins - r.price, rides: [...s.rides, id], ride: id }); return true; },
      pickRide: (id) => { if (get().rides.includes(id)) set({ ride: id }); },
      sawHelp: () => set({ seenHelp: true }),
      setAutoFire: (on) => set({ autoFire: on }),
      setSens: (v) => set({ sens: Math.max(0.4, Math.min(2.2, v)) }),
      setKillCam: (on) => set({ killCam: on }),
      goTo: (stage) => set((s) => (stage <= s.stage ? { prog: stage === s.stage ? s.prog : null } : {})),
    }),
    {
      name: "momoblobs-getaway", version: 1, storage: createJSONStorage(() => localStorage),
      migrate: (old) => ({ ...FRESH, ...(old as Partial<GgSave>) }) as GgStore,
      onRehydrateStorage: () => (s) => { if (s) { s.crews = joinedCrew(s.stage, s.crews); s.rides = joinedRides(s.stage, s.rides); } },
    },
  ),
);
export function useGgHydrated() {
  return useSyncExternalStore((cb) => useGg.persist.onFinishHydration(cb), () => useGg.persist.hasHydrated(), () => false);
}
