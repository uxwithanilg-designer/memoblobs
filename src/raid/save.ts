// Blockfire Raiders progress on this device: the stage you're on and how far into its raid you got (leave in the
// middle and come back: you start at the gate of the zone you were in, with the zones before it cleared, your perk
// cards, your power weapon and your grenades), coins, the upgrades, which raiders you have and who you play, a few
// totals, and the play settings (auto-fire, look speed).
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { HEROES, NO_LEVELS, UPGRADES, upgradeCost, type HeroId, type Levels, type PerkId, type PowerGun, type UpgradeId } from "./gear";

export interface RaidProgress { stage: number; zone: number; perks: Partial<Record<PerkId, number>>; power: { gun: PowerGun; ammo: number } | null; grenades: number; second: boolean }
interface RaidSave {
  stage: number; prog: RaidProgress | null;
  coins: number; levels: Levels; hero: HeroId; heroes: HeroId[];
  cleared: number; best: number; kills: number; bosses: number; rescued: number;
  seenHelp: boolean; autoFire: boolean; sens: number;
}
interface RaidStore extends RaidSave {
  setCoins: (n: number) => void;
  setProgress: (p: RaidProgress) => void;
  clear: (stage: number, kills: number, rescued: number, boss: boolean) => void;
  upgrade: (u: UpgradeId) => boolean;
  buyHero: (id: HeroId) => boolean;
  pickHero: (id: HeroId) => void;
  sawHelp: () => void;
  setAutoFire: (on: boolean) => void;
  setSens: (v: number) => void;
}
const FRESH: RaidSave = {
  stage: 1, prog: null, coins: 0, levels: { ...NO_LEVELS }, hero: "rook", heroes: ["rook"],
  cleared: 0, best: 0, kills: 0, bosses: 0, rescued: 0, seenHelp: false, autoFire: true, sens: 1,
};
/** raiders who join by themselves once you reach their stage */
const joined = (stage: number, have: HeroId[]) => { const out = [...have]; for (const h of HEROES) if (h.unlockAt <= stage && !out.includes(h.id)) out.push(h.id); return out; };

export const useRaid = create<RaidStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      setProgress: (p) => set({ prog: { ...p, perks: { ...p.perks }, power: p.power ? { ...p.power } : null } }),
      clear: (stage, kills, rescued, boss) => set((s) => {
        const next = Math.max(s.stage, stage + 1);
        return {
          stage: next, prog: null, heroes: joined(next, s.heroes),
          cleared: s.cleared + (stage >= s.stage ? 1 : 0), best: Math.max(s.best, stage),
          kills: s.kills + kills, rescued: s.rescued + rescued, bosses: s.bosses + (boss ? 1 : 0),
        };
      }),
      upgrade: (u) => {
        const s = get(), lv = s.levels[u], max = UPGRADES.find((x) => x.id === u)!.max;
        if (lv >= max) return false;
        const cost = upgradeCost(u, lv);
        if (s.coins < cost) return false;
        set({ coins: s.coins - cost, levels: { ...s.levels, [u]: lv + 1 } });
        return true;
      },
      buyHero: (id) => {
        const s = get(), h = HEROES.find((x) => x.id === id);
        if (!h || s.heroes.includes(id) || s.coins < h.price) return false;
        set({ coins: s.coins - h.price, heroes: [...s.heroes, id], hero: id });
        return true;
      },
      pickHero: (id) => { if (get().heroes.includes(id)) set({ hero: id }); },
      sawHelp: () => set({ seenHelp: true }),
      setAutoFire: (on) => set({ autoFire: on }),
      setSens: (v) => set({ sens: Math.max(0.4, Math.min(2.2, v)) }),
    }),
    {
      name: "momoblobs-blockfire", version: 1, storage: createJSONStorage(() => localStorage),
      migrate: (old) => ({ ...FRESH, ...(old as Partial<RaidSave>) }) as RaidStore,
      onRehydrateStorage: () => (s) => { if (s) s.heroes = joined(s.stage, s.heroes); },
    },
  ),
);
export function useRaidHydrated() {
  return useSyncExternalStore((cb) => useRaid.persist.onFinishHydration(cb), () => useRaid.persist.hasHydrated(), () => false);
}
