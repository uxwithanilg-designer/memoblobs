// Sunfang Run progress on this device: the stage and leg you're on (saved at every shrine, so leave in the middle of an
// expedition and you come back to the same leg), coins, gems, hearts, the wrist guns you own and the one you wear, your
// bombs and stored powers, upgrades, the runners you've unlocked and the one you play, whether you've seen the how-to,
// your best distance and a few totals for the stats line.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { BOMBS, GUNS, MAX_UP, POWERS, RUNNERS, START_HEARTS, heartsMax, upCost, type BombId, type GunId, type PowerId, type RunnerId, type UpgradeId } from "./data";

export type Totals = { metres: number; coins: number; foes: number; bosses: number; stages: number; falls: number; gems: number };
interface FangSave {
  stage: number; leg: number; coins: number; gems: number; hearts: number;
  gun: GunId; guns: GunId[]; bomb: BombId; bombs: Record<BombId, number>; powers: Record<PowerId, number>;
  upgrades: Record<UpgradeId, number>; runner: RunnerId; runners: RunnerId[]; tutorial: boolean; best: number; bestRun: number; totals: Totals;
}
interface FangStore extends FangSave {
  setCoins: (n: number) => void; setGems: (n: number) => void; setHearts: (n: number) => void; setBombs: (b: Record<BombId, number>) => void; setPowers: (p: Record<PowerId, number>) => void;
  addTotals: (t: Partial<Totals>) => void; checkpoint: (stage: number, leg: number) => void; setBestRun: (m: number) => void;
  buyGun: (id: GunId) => boolean; useGun: (id: GunId) => void; buyBomb: (id: BombId) => boolean; useBomb: (id: BombId) => void; buyPower: (id: PowerId) => boolean;
  upgrade: (id: UpgradeId) => boolean; buyRunner: (id: RunnerId) => boolean; useRunner: (id: RunnerId) => void; sawTutorial: () => void; jumpTo: (stage: number) => void;
}
const NO_BOMBS = Object.fromEntries(BOMBS.map((b) => [b.id, 0])) as Record<BombId, number>;
const NO_POWERS = Object.fromEntries(POWERS.map((p) => [p.id, 0])) as Record<PowerId, number>;
const FRESH: FangSave = {
  stage: 1, leg: 0, coins: 0, gems: 0, hearts: START_HEARTS,
  gun: "spark", guns: ["spark"], bomb: "clay", bombs: { ...NO_BOMBS, clay: 3, fire: 1 }, powers: { ...NO_POWERS, magnet: 1, shield: 1, wings: 1 },
  upgrades: { hearts: 0, gun: 0, magnet: 0, shield: 0, boost: 0, wings: 0, coins: 0, bombs: 0, chase: 0 }, runner: "nova", runners: ["nova"], tutorial: false, best: 1, bestRun: 0,
  totals: { metres: 0, coins: 0, foes: 0, bosses: 0, stages: 0, falls: 0, gems: 0 },
};
export const useFang = create<FangStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      setGems: (n) => set({ gems: Math.max(0, Math.floor(n)) }),
      setHearts: (n) => set((s) => ({ hearts: Math.max(0, Math.min(heartsMax(s.upgrades.hearts, s.runner), n)) })),
      setBombs: (b) => set({ bombs: { ...NO_BOMBS, ...b } }),
      setPowers: (p) => set({ powers: { ...NO_POWERS, ...p } }),
      addTotals: (t) => set((s) => {
        const o = { ...s.totals };
        for (const k of Object.keys(o) as (keyof Totals)[]) o[k] += t[k] ?? 0;
        return { totals: o };
      }),
      checkpoint: (stage, leg) => set((s) => ({ stage, leg, best: Math.max(s.best, stage) })),
      setBestRun: (m) => set((s) => ({ bestRun: Math.max(s.bestRun, Math.floor(m)) })),
      buyGun: (id) => { const s = get(), g = GUNS.find((x) => x.id === id); if (!g || s.guns.includes(id) || s.coins < g.price) return false; set({ coins: s.coins - g.price, guns: [...s.guns, id], gun: id }); return true; },
      useGun: (id) => { if (get().guns.includes(id)) set({ gun: id }); },
      buyBomb: (id) => { const s = get(), b = BOMBS.find((x) => x.id === id); if (!b || s.coins < b.price) return false; set({ coins: s.coins - b.price, bombs: { ...s.bombs, [id]: (s.bombs[id] ?? 0) + b.pack }, bomb: id }); return true; },
      useBomb: (id) => set({ bomb: id }),
      buyPower: (id) => { const s = get(), p = POWERS.find((x) => x.id === id); if (!p || s.coins < p.price) return false; set({ coins: s.coins - p.price, powers: { ...s.powers, [id]: (s.powers[id] ?? 0) + 1 } }); return true; },
      upgrade: (id) => { const s = get(), lv = s.upgrades[id] ?? 0, c = upCost(lv); if (lv >= MAX_UP || s.coins < c) return false; const up = { ...s.upgrades, [id]: lv + 1 }; set({ coins: s.coins - c, upgrades: up, hearts: id === "hearts" ? Math.min(heartsMax(up.hearts, s.runner), s.hearts + 1) : s.hearts }); return true; },
      buyRunner: (id) => {
        const s = get(), r = RUNNERS.find((x) => x.id === id); if (!r || s.runners.includes(id)) return false;
        if (r.gems > 0) { if (s.gems < r.gems) return false; set({ gems: s.gems - r.gems, runners: [...s.runners, id], runner: id }); return true; }
        if (s.coins < r.price) return false; set({ coins: s.coins - r.price, runners: [...s.runners, id], runner: id }); return true;
      },
      useRunner: (id) => { if (get().runners.includes(id)) set((s) => ({ runner: id, hearts: Math.min(s.hearts, heartsMax(s.upgrades.hearts, id)) })); },
      sawTutorial: () => set({ tutorial: true }),
      jumpTo: (stage) => set((s) => (stage <= s.best ? { stage, leg: 0 } : {})),
    }),
    {
      name: "momoblobs-sunfang", version: 1, storage: createJSONStorage(() => localStorage),
      merge: (p, c) => { const o = (p ?? {}) as Partial<FangSave>; return { ...c, ...o, bombs: { ...NO_BOMBS, ...(o.bombs ?? {}) }, powers: { ...NO_POWERS, ...(o.powers ?? {}) }, upgrades: { ...c.upgrades, ...(o.upgrades ?? {}) }, totals: { ...c.totals, ...(o.totals ?? {}) } }; },
    },
  ),
);
export function useFangHydrated() {
  return useSyncExternalStore((cb) => useFang.persist.onFinishHydration(cb), () => useFang.persist.hasHydrated(), () => false);
}
