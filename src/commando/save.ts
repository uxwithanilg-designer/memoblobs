// Cubeland Commando progress on this device: the stage you're on and how far into it you got (leave in the middle and
// come back to the same phase and wave), gems, the Forge upgrades, which commandos and which Armory guns you have, who
// you play and the two guns you carry, a few totals, and the play settings (auto-fire, look speed, cinematic
// cameras, which grenade is selected).
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { ARMORY, GUNS, HEROES, NO_LEVELS, NADES, NADE_IDS, UPGRADES, upgradeCost, type ArmoryId, type HeroId, type Levels, type NadeId, type UpgradeId } from "./gear";

export interface RunProgress { stage: number; phase: number; wave: number; done: number }
interface CommandoSave {
  stage: number; prog: RunProgress | null;
  gems: number; levels: Levels; hero: HeroId; heroes: HeroId[]; guns: ArmoryId[]; loadout: [ArmoryId, ArmoryId]; nade: NadeId;
  cleared: number; best: number; kills: number; bosses: number; rescued: number; purified: number;
  seenHelp: boolean; autoFire: boolean; sens: number; cine: boolean;
}
interface CommandoStore extends CommandoSave {
  setGems: (n: number) => void;
  setProgress: (p: RunProgress) => void;
  clear: (stage: number, kills: number, rescued: number, boss: boolean, purified: number) => void;
  upgrade: (u: UpgradeId) => boolean;
  buyHero: (id: HeroId) => boolean; pickHero: (id: HeroId) => void;
  buyGun: (id: ArmoryId) => boolean; equipGun: (id: ArmoryId, slot: 0 | 1) => void;
  pickNade: (id: NadeId) => void;
  sawHelp: () => void; setAutoFire: (on: boolean) => void; setSens: (v: number) => void; setCine: (on: boolean) => void;
}
const FRESH: CommandoSave = {
  stage: 1, prog: null, gems: 0, levels: { ...NO_LEVELS }, hero: "rook", heroes: ["rook"], guns: ["pebble", "buzz"], loadout: ["buzz", "pebble"], nade: "dynamite",
  cleared: 0, best: 0, kills: 0, bosses: 0, rescued: 0, purified: 0, seenHelp: false, autoFire: true, sens: 1, cine: true,
};
/** commandos and guns that join by themselves once you reach their stage */
const joinedHeroes = (stage: number, have: HeroId[]) => { const out = [...have]; for (const h of HEROES) if (h.unlockAt <= stage && !out.includes(h.id)) out.push(h.id); return out; };
const joinedGuns = (stage: number, have: ArmoryId[]) => { const out = [...have]; for (const g of ARMORY) if (GUNS[g].unlockAt <= stage && !out.includes(g)) out.push(g); return out; };
export const nadesOpen = (stage: number) => NADE_IDS.filter((n) => NADES[n].unlockAt <= stage);

export const useCommando = create<CommandoStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setGems: (n) => set({ gems: Math.max(0, Math.floor(n)) }),
      setProgress: (p) => set({ prog: { ...p } }),
      clear: (stage, kills, rescued, boss, purified) => set((s) => {
        const next = Math.max(s.stage, stage + 1);
        return {
          stage: next, prog: null, heroes: joinedHeroes(next, s.heroes), guns: joinedGuns(next, s.guns),
          cleared: s.cleared + (stage >= s.stage ? 1 : 0), best: Math.max(s.best, stage),
          kills: s.kills + kills, rescued: s.rescued + rescued, bosses: s.bosses + (boss ? 1 : 0), purified: s.purified + purified,
        };
      }),
      upgrade: (u) => {
        const s = get(), lv = s.levels[u], max = UPGRADES.find((x) => x.id === u)!.max;
        if (lv >= max) return false;
        const cost = upgradeCost(u, lv);
        if (s.gems < cost) return false;
        set({ gems: s.gems - cost, levels: { ...s.levels, [u]: lv + 1 } });
        return true;
      },
      buyHero: (id) => { const s = get(), h = HEROES.find((x) => x.id === id); if (!h || s.heroes.includes(id) || s.gems < h.price) return false; set({ gems: s.gems - h.price, heroes: [...s.heroes, id], hero: id }); return true; },
      pickHero: (id) => { if (get().heroes.includes(id)) set({ hero: id }); },
      buyGun: (id) => { const s = get(), g = GUNS[id]; if (!g || s.guns.includes(id)) return false; if (s.gems < g.price && s.stage < g.unlockAt) return false; set({ gems: s.stage >= g.unlockAt ? s.gems : s.gems - g.price, guns: [...s.guns, id] }); return true; },
      equipGun: (id, slot) => { const s = get(); if (!s.guns.includes(id)) return; const l: [ArmoryId, ArmoryId] = [...s.loadout]; const other = slot === 0 ? 1 : 0; if (l[other] === id) l[other] = l[slot]; l[slot] = id; set({ loadout: l }); },
      pickNade: (id) => set({ nade: id }),
      sawHelp: () => set({ seenHelp: true }),
      setAutoFire: (on) => set({ autoFire: on }),
      setSens: (v) => set({ sens: Math.max(0.4, Math.min(2.4, v)) }),
      setCine: (on) => set({ cine: on }),
    }),
    {
      name: "momoblobs-commando", version: 1, storage: createJSONStorage(() => localStorage),
      onRehydrateStorage: () => (s) => { if (s) { s.heroes = joinedHeroes(s.stage, s.heroes ?? ["rook"]); s.guns = joinedGuns(s.stage, s.guns ?? ["pebble", "buzz"]); } },
    },
  ),
);
export function useCommandoHydrated() {
  return useSyncExternalStore((cb) => useCommando.persist.onFinishHydration(cb), () => useCommando.persist.hasHydrated(), () => false);
}
