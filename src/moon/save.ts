// Moonblade Ninja progress on this device: the stage you're on and the checkpoint shrine you last lit (leave in the
// middle of a stage and come back to that shrine, with the mission's progress as it was), coins, the Dojo upgrades,
// the ninjas you have and who you play, a few journey totals, and the play settings.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { HEROES, NO_LEVELS, UPGRADES, upgradeCost, type HeroId, type Levels, type UpgradeId } from "./gear";

export interface Checkpoint { stage: number; sec: number; count: number; done: number[]; general: number }
interface MoonSave {
  stage: number; cp: Checkpoint | null; coins: number; levels: Levels; hero: HeroId; heroes: HeroId[];
  best: number; kills: number; rescued: number; bosses: number; stars: number;
  seenHelp: boolean; cine: boolean; shake: boolean;
}
interface MoonStore extends MoonSave {
  setCoins: (n: number) => void;
  setCheckpoint: (c: Checkpoint) => void;
  clear: (stage: number, kills: number, rescued: number, boss: boolean) => void;
  upgrade: (u: UpgradeId) => boolean;
  buyHero: (id: HeroId) => boolean; pickHero: (id: HeroId) => void;
  sawHelp: () => void; setCine: (on: boolean) => void; setShake: (on: boolean) => void;
  goStage: (n: number) => void;
}
const FRESH: MoonSave = { stage: 1, cp: null, coins: 0, levels: { ...NO_LEVELS }, hero: "kaito", heroes: ["kaito"], best: 0, kills: 0, rescued: 0, bosses: 0, stars: 0, seenHelp: false, cine: true, shake: true };
/** ninjas freed by reaching their stage */
const joined = (stage: number, have: HeroId[]) => { const out = [...have]; for (const h of HEROES) if (h.unlockAt <= stage && !out.includes(h.id)) out.push(h.id); return out; };

export const useMoon = create<MoonStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      setCheckpoint: (c) => set({ cp: { ...c, done: [...c.done] } }),
      clear: (stage, kills, rescued, boss) => set((s) => {
        const next = Math.max(s.stage, stage + 1);
        return { stage: next, cp: null, heroes: joined(next, s.heroes), best: Math.max(s.best, stage), kills: s.kills + kills, rescued: s.rescued + rescued, bosses: s.bosses + (boss ? 1 : 0) };
      }),
      upgrade: (u) => {
        const s = get(), lv = s.levels[u], max = UPGRADES.find((x) => x.id === u)!.max;
        if (lv >= max) return false;
        const cost = upgradeCost(u, lv);
        if (s.coins < cost) return false;
        set({ coins: s.coins - cost, levels: { ...s.levels, [u]: lv + 1 } });
        return true;
      },
      buyHero: (id) => { const s = get(), h = HEROES.find((x) => x.id === id); if (!h || s.heroes.includes(id) || s.coins < h.price) return false; set({ coins: s.coins - h.price, heroes: [...s.heroes, id], hero: id }); return true; },
      pickHero: (id) => { if (get().heroes.includes(id)) set({ hero: id }); },
      sawHelp: () => set({ seenHelp: true }),
      setCine: (on) => set({ cine: on }),
      setShake: (on) => set({ shake: on }),
      goStage: (n) => set((s) => (n >= 1 && n <= s.stage ? { stage: n, cp: s.cp && s.cp.stage === n ? s.cp : null } : {})),
    }),
    {
      name: "momoblobs-moon", version: 1, storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ stage: s.stage, cp: s.cp, coins: s.coins, levels: s.levels, hero: s.hero, heroes: s.heroes, best: s.best, kills: s.kills, rescued: s.rescued, bosses: s.bosses, stars: s.stars, seenHelp: s.seenHelp, cine: s.cine, shake: s.shake }),
      onRehydrateStorage: () => (s) => { if (s) s.heroes = joined(s.stage, s.heroes ?? ["kaito"]); },
    },
  ),
);
export function useMoonHydrated() {
  return useSyncExternalStore((cb) => useMoon.persist.onFinishHydration(cb), () => useMoon.persist.hasHydrated(), () => false);
}
