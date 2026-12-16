// Valet Vendetta progress on this device: the stage and job you're on (saved at the start of every job, so leave in
// the middle of a stage and you come back to the same job), coins, hearts, the roof guns you own and the one fitted,
// your bombs and power-ups, upgrades, the cars you've won back (your garage), whether you've seen the how-to, and a
// few totals for the stats line.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { BOMBS, GUNS, MAX_UP, POWERS, START_HEARTS, heartsMax, upCost, type Body, type BombId, type GunId, type PowerId, type UpgradeId } from "./data";

export type Totals = { parks: number; perfect: number; wrecks: number; bosses: number; stages: number; coins: number };
interface ValetSave {
  stage: number; job: number; coins: number; hearts: number;
  gun: GunId; guns: GunId[]; bomb: BombId; bombs: Record<BombId, number>; powers: Record<PowerId, number>;
  upgrades: Record<UpgradeId, number>; garage: Body[]; tutorial: boolean; best: number; totals: Totals;
}
interface ValetStore extends ValetSave {
  setCoins: (n: number) => void; setHearts: (n: number) => void; setBombs: (b: Record<BombId, number>) => void; setPowers: (p: Record<PowerId, number>) => void;
  addTotals: (t: Partial<Totals>) => void; checkpoint: (stage: number, job: number) => void; addCar: (b: Body) => void;
  buyGun: (id: GunId) => boolean; useGun: (id: GunId) => void; buyBomb: (id: BombId) => boolean; useBomb: (id: BombId) => void; buyPower: (id: PowerId) => boolean;
  upgrade: (id: UpgradeId) => boolean; sawTutorial: () => void; jumpTo: (stage: number) => void;
}
const NO_BOMBS = Object.fromEntries(BOMBS.map((b) => [b.id, 0])) as Record<BombId, number>;
const NO_POWERS = Object.fromEntries(POWERS.map((p) => [p.id, 0])) as Record<PowerId, number>;
const FRESH: ValetSave = {
  stage: 1, job: 0, coins: 0, hearts: START_HEARTS,
  gun: "smg", guns: ["smg"], bomb: "mine", bombs: { ...NO_BOMBS, mine: 3, oil: 2 }, powers: { ...NO_POWERS, repair: 2, shield: 1, slowmo: 1 },
  upgrades: { engine: 0, grip: 0, armor: 0, gunner: 0, nitro: 0, stealth: 0, coins: 0, hearts: 0 }, garage: [], tutorial: false, best: 1,
  totals: { parks: 0, perfect: 0, wrecks: 0, bosses: 0, stages: 0, coins: 0 },
};
export const useValet = create<ValetStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      setHearts: (n) => set((s) => ({ hearts: Math.max(0, Math.min(heartsMax(s.upgrades.hearts), n)) })),
      setBombs: (b) => set({ bombs: { ...NO_BOMBS, ...b } }),
      setPowers: (p) => set({ powers: { ...NO_POWERS, ...p } }),
      addTotals: (t) => set((s) => {
        const o = { ...s.totals };
        for (const k of Object.keys(o) as (keyof Totals)[]) o[k] += t[k] ?? 0;
        return { totals: o };
      }),
      checkpoint: (stage, job) => set((s) => ({ stage, job, best: Math.max(s.best, stage) })),
      addCar: (b) => set((s) => (s.garage.includes(b) ? {} : { garage: [...s.garage, b] })),
      buyGun: (id) => { const s = get(), g = GUNS.find((x) => x.id === id); if (!g || s.guns.includes(id) || s.coins < g.price) return false; set({ coins: s.coins - g.price, guns: [...s.guns, id], gun: id }); return true; },
      useGun: (id) => { if (get().guns.includes(id)) set({ gun: id }); },
      buyBomb: (id) => { const s = get(), b = BOMBS.find((x) => x.id === id); if (!b || s.coins < b.price) return false; set({ coins: s.coins - b.price, bombs: { ...s.bombs, [id]: (s.bombs[id] ?? 0) + b.pack }, bomb: id }); return true; },
      useBomb: (id) => set({ bomb: id }),
      buyPower: (id) => { const s = get(), p = POWERS.find((x) => x.id === id); if (!p || s.coins < p.price) return false; set({ coins: s.coins - p.price, powers: { ...s.powers, [id]: (s.powers[id] ?? 0) + 1 } }); return true; },
      upgrade: (id) => { const s = get(), lv = s.upgrades[id] ?? 0, c = upCost(lv); if (lv >= MAX_UP || s.coins < c) return false; const up = { ...s.upgrades, [id]: lv + 1 }; set({ coins: s.coins - c, upgrades: up, hearts: id === "hearts" ? Math.min(heartsMax(up.hearts), s.hearts + 1) : s.hearts }); return true; },
      sawTutorial: () => set({ tutorial: true }),
      jumpTo: (stage) => set((s) => (stage <= s.best ? { stage, job: 0 } : {})),
    }),
    { name: "momoblobs-valet", version: 1, storage: createJSONStorage(() => localStorage), merge: (p, c) => { const o = (p ?? {}) as Partial<ValetSave>; return { ...c, ...o, bombs: { ...NO_BOMBS, ...(o.bombs ?? {}) }, powers: { ...NO_POWERS, ...(o.powers ?? {}) }, upgrades: { ...c.upgrades, ...(o.upgrades ?? {}) }, totals: { ...c.totals, ...(o.totals ?? {}) } }; } },
  ),
);
export function useValetHydrated() {
  return useSyncExternalStore((cb) => useValet.persist.onFinishHydration(cb), () => useValet.persist.hasHydrated(), () => false);
}
