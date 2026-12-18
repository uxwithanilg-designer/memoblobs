// Thunderback progress on this device: the stage and sector you're on (saved at every sector, so leave mid-rampage and
// you come back to the same sector), coins, gems, hearts, the gauntlets you own and the one you wear, bombs and stored
// powers, upgrades, the silverbacks you've unlocked and the one you play, settings (camera speed, auto-aim, camera
// distance, shake), whether you've seen the how-to, and a few totals for the stats line.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { APES, BOMBS, GAUNTS, MAX_UP, POWERS, START_HEARTS, heartsMax, upCost, type ApeId, type BombId, type GauntId, type PowerId, type UpgradeId } from "./data";

export type Totals = { buildings: number; robots: number; cars: number; coins: number; titans: number; stages: number; crowns: number; knockdowns: number };
export interface Settings { sens: number; aim: boolean; far: boolean; shake: boolean }
interface ThunderSave {
  stage: number; sector: number; coins: number; gems: number; hearts: number;
  gaunts: GauntId[]; gaunt: GauntId; bomb: BombId; bombs: Record<BombId, number>; powers: Record<PowerId, number>;
  upgrades: Record<UpgradeId, number>; ape: ApeId; apes: ApeId[]; tutorial: boolean; best: number; totals: Totals; settings: Settings;
}
interface ThunderStore extends ThunderSave {
  setCoins: (n: number) => void; setGems: (n: number) => void; setHearts: (n: number) => void; setBombs: (b: Record<BombId, number>) => void; setPowers: (p: Record<PowerId, number>) => void;
  addTotals: (t: Partial<Totals>) => void; checkpoint: (stage: number, sector: number) => void;
  buyGaunt: (id: GauntId) => boolean; wear: (id: GauntId) => void; buyBomb: (id: BombId) => boolean; useBomb: (id: BombId) => void; buyPower: (id: PowerId) => boolean;
  upgrade: (id: UpgradeId) => boolean; buyApe: (id: ApeId) => boolean; useApe: (id: ApeId) => void; sawTutorial: () => void; jumpTo: (stage: number) => void; setSettings: (s: Partial<Settings>) => void;
}
const NO_BOMBS = Object.fromEntries(BOMBS.map((b) => [b.id, 0])) as Record<BombId, number>;
const NO_POWERS = Object.fromEntries(POWERS.map((p) => [p.id, 0])) as Record<PowerId, number>;
const FRESH: ThunderSave = {
  stage: 1, sector: 0, coins: 0, gems: 0, hearts: START_HEARTS,
  gaunts: ["storm"], gaunt: "storm", bomb: "barrel", bombs: { ...NO_BOMBS, barrel: 4, storm: 1 }, powers: { ...NO_POWERS, rage: 1, clap: 1, feast: 1 },
  upgrades: { health: 0, hearts: 0, power: 0, smash: 0, speed: 0, throw: 0, gaunt: 0, armor: 0, magnet: 0, roar: 0 }, ape: "thunder", apes: ["thunder"], tutorial: false, best: 1,
  totals: { buildings: 0, robots: 0, cars: 0, coins: 0, titans: 0, stages: 0, crowns: 0, knockdowns: 0 }, settings: { sens: 1, aim: true, far: false, shake: true },
};
export const useThunder = create<ThunderStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      setGems: (n) => set({ gems: Math.max(0, Math.floor(n)) }),
      setHearts: (n) => set((s) => ({ hearts: Math.max(0, Math.min(heartsMax(s.upgrades.hearts), n)) })),
      setBombs: (b) => set({ bombs: { ...NO_BOMBS, ...b } }),
      setPowers: (p) => set({ powers: { ...NO_POWERS, ...p } }),
      addTotals: (t) => set((s) => { const o = { ...s.totals }; for (const k of Object.keys(o) as (keyof Totals)[]) o[k] += t[k] ?? 0; return { totals: o }; }),
      checkpoint: (stage, sector) => set((s) => ({ stage, sector, best: Math.max(s.best, stage) })),
      buyGaunt: (id) => { const s = get(), g = GAUNTS.find((x) => x.id === id); if (!g || s.gaunts.includes(id) || s.coins < g.price) return false; set({ coins: s.coins - g.price, gaunts: [...s.gaunts, id], gaunt: id }); return true; },
      wear: (id) => { if (get().gaunts.includes(id)) set({ gaunt: id }); },
      buyBomb: (id) => { const s = get(), b = BOMBS.find((x) => x.id === id); if (!b || s.coins < b.price) return false; set({ coins: s.coins - b.price, bombs: { ...s.bombs, [id]: (s.bombs[id] ?? 0) + b.pack }, bomb: id }); return true; },
      useBomb: (id) => set({ bomb: id }),
      buyPower: (id) => { const s = get(), p = POWERS.find((x) => x.id === id); if (!p || s.coins < p.price) return false; set({ coins: s.coins - p.price, powers: { ...s.powers, [id]: (s.powers[id] ?? 0) + 1 } }); return true; },
      upgrade: (id) => { const s = get(), lv = s.upgrades[id] ?? 0, c = upCost(lv); if (lv >= MAX_UP || s.coins < c) return false; const up = { ...s.upgrades, [id]: lv + 1 }; set({ coins: s.coins - c, upgrades: up, hearts: id === "hearts" ? Math.min(heartsMax(up.hearts), s.hearts + 1) : s.hearts }); return true; },
      buyApe: (id) => {
        const s = get(), a = APES.find((x) => x.id === id); if (!a || s.apes.includes(id)) return false;
        if (a.gems > 0) { if (s.gems < a.gems) return false; set({ gems: s.gems - a.gems, apes: [...s.apes, id], ape: id }); return true; }
        if (s.coins < a.price) return false; set({ coins: s.coins - a.price, apes: [...s.apes, id], ape: id }); return true;
      },
      useApe: (id) => { if (get().apes.includes(id)) set({ ape: id }); },
      sawTutorial: () => set({ tutorial: true }),
      jumpTo: (stage) => set((s) => (stage <= s.best ? { stage, sector: 0 } : {})),
      setSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
    }),
    {
      name: "momoblobs-thunderback", version: 1, storage: createJSONStorage(() => localStorage),
      merge: (p, c) => { const o = (p ?? {}) as Partial<ThunderSave>; return { ...c, ...o, bombs: { ...NO_BOMBS, ...(o.bombs ?? {}) }, powers: { ...NO_POWERS, ...(o.powers ?? {}) }, upgrades: { ...c.upgrades, ...(o.upgrades ?? {}) }, totals: { ...c.totals, ...(o.totals ?? {}) }, settings: { ...c.settings, ...(o.settings ?? {}) } }; },
    },
  ),
);
export function useThunderHydrated() {
  return useSyncExternalStore((cb) => useThunder.persist.onFinishHydration(cb), () => useThunder.persist.hasHydrated(), () => false);
}
