// Treasure Smash progress on this device: the stage you're on and which of its treasures you've already dug up (leave in
// the middle of a dig and come back: you start on the same site with what you found still found), coins, your ammo
// and bombs, the upgrades, hero suits, a few totals, and the play settings (auto-fire, look speed).
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { MAX_LEVEL, NO_UPGRADES, upgradeCost, type AmmoKind, type BombKind, type Levels, type UpgradeId } from "./gear";
import { HERO_SKINS } from "./rigs";

export type Ammo = Record<AmmoKind, number>;
export type Bombs = Record<BombKind, number>;
interface TroveSave {
  stage: number; found: number[]; foundStage: number;
  coins: number; ammo: Ammo; bombs: Bombs;
  levels: Levels; skin: string; skins: string[];
  gold: number; diamonds: number; cleared: number; best: number; chests: number;
  seenHelp: boolean; autoFire: boolean; sens: number;
}
interface TroveStore extends TroveSave {
  setCoins: (n: number) => void;
  setFound: (stage: number, found: number[]) => void;
  setKit: (ammo: Ammo, bombs: Bombs) => void;
  clear: (stage: number, gold: number, diamonds: number) => void;
  upgrade: (u: UpgradeId) => boolean;
  buySkin: (id: string) => boolean;
  wear: (id: string) => void;
  sawHelp: () => void;
  setAutoFire: (on: boolean) => void;
  setSens: (v: number) => void;
}
export const START_AMMO: Ammo = { bullets: 90, shells: 0, rockets: 0, cells: 0 };
export const START_BOMBS: Bombs = { dynamite: 3, cluster: 0, mega: 0 };
const FRESH: TroveSave = {
  stage: 1, found: [], foundStage: 0, coins: 0, ammo: { ...START_AMMO }, bombs: { ...START_BOMBS },
  levels: { ...NO_UPGRADES }, skin: "dusty", skins: ["dusty"],
  gold: 0, diamonds: 0, cleared: 0, best: 0, chests: 0, seenHelp: false, autoFire: true, sens: 1,
};

export const useTrove = create<TroveStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      setFound: (stage, found) => set({ foundStage: stage, found: [...found] }),
      setKit: (ammo, bombs) => set({ ammo: { ...ammo }, bombs: { ...bombs } }),
      clear: (stage, gold, diamonds) => set((s) => ({
        stage: Math.max(s.stage, stage + 1), found: [], foundStage: stage + 1,
        cleared: s.cleared + (stage >= s.stage ? 1 : 0), best: Math.max(s.best, stage),
        gold: s.gold + gold, diamonds: s.diamonds + diamonds, chests: s.chests + 1,
      })),
      upgrade: (u) => {
        const s = get(), lv = s.levels[u];
        if (lv >= MAX_LEVEL) return false;
        const cost = upgradeCost(lv);
        if (s.coins < cost) return false;
        set({ coins: s.coins - cost, levels: { ...s.levels, [u]: lv + 1 } });
        return true;
      },
      buySkin: (id) => {
        const s = get(), sk = HERO_SKINS.find((x) => x.id === id);
        if (!sk || s.skins.includes(id) || s.coins < sk.price) return false;
        set({ coins: s.coins - sk.price, skins: [...s.skins, id], skin: id });
        return true;
      },
      wear: (id) => { if (get().skins.includes(id)) set({ skin: id }); },
      sawHelp: () => set({ seenHelp: true }),
      setAutoFire: (on) => set({ autoFire: on }),
      setSens: (v) => set({ sens: Math.max(0.4, Math.min(2.2, v)) }),
    }),
    { name: "momoblobs-treasuresmash", version: 1, storage: createJSONStorage(() => localStorage), migrate: (old) => ({ ...FRESH, ...(old as Partial<TroveSave>) }) as TroveStore },
  ),
);
export function useTroveHydrated() {
  return useSyncExternalStore((cb) => useTrove.persist.onFinishHydration(cb), () => useTrove.persist.hasHydrated(), () => false);
}
