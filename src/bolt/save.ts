// Featherbolt Wars progress on this device: the stage and fort you're on (saved at the start of every fort, so leave
// mid-stage and you come back to the same fort), coins, hearts, the launchers you own and the one you use, your bombs
// and power-ups, upgrades, whether you've seen the how-to, and a few totals for the stats line.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { BOMBS, GUNS, MAX_UP, POWERS, START_HEARTS, heartsMax, upCost, type BombId, type GunId, type PowerId, type UpgradeId } from "./data";

export type Totals = { foes: number; forts: number; birds: number; eggs: number; bosses: number };
interface BoltSave {
  stage: number; fort: number; coins: number; hearts: number;
  gun: GunId; guns: GunId[]; bomb: BombId; bombs: Record<BombId, number>; powers: Record<PowerId, number>;
  upgrades: Record<UpgradeId, number>; tutorial: boolean; best: number; totals: Totals;
}
interface BoltStore extends BoltSave {
  setCoins: (n: number) => void; setHearts: (n: number) => void; setBombs: (b: Record<BombId, number>) => void; setPowers: (p: Record<PowerId, number>) => void;
  addTotals: (t: Partial<Totals>) => void; checkpoint: (stage: number, fort: number) => void;
  buyGun: (id: GunId) => boolean; useGun: (id: GunId) => void; buyBomb: (id: BombId) => boolean; useBomb: (id: BombId) => void; buyPower: (id: PowerId) => boolean;
  upgrade: (id: UpgradeId) => boolean; sawTutorial: () => void;
}
const NO_BOMBS = Object.fromEntries(BOMBS.map((b) => [b.id, 0])) as Record<BombId, number>;
const NO_POWERS = Object.fromEntries(POWERS.map((p) => [p.id, 0])) as Record<PowerId, number>;
const FRESH: BoltSave = {
  stage: 1, fort: 0, coins: 0, hearts: START_HEARTS,
  gun: "twig", guns: ["twig"], bomb: "egg", bombs: { ...NO_BOMBS, egg: 3 }, powers: { ...NO_POWERS, aim: 2, triple: 1 },
  upgrades: { might: 0, pull: 0, flock: 0, coins: 0, hearts: 0, luck: 0 }, tutorial: false, best: 1,
  totals: { foes: 0, forts: 0, birds: 0, eggs: 0, bosses: 0 },
};
export const useBolt = create<BoltStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      setHearts: (n) => set((s) => ({ hearts: Math.max(0, Math.min(heartsMax(s.upgrades.hearts), n)) })),
      setBombs: (b) => set({ bombs: { ...NO_BOMBS, ...b } }),
      setPowers: (p) => set({ powers: { ...NO_POWERS, ...p } }),
      addTotals: (t) => set((s) => ({ totals: { foes: s.totals.foes + (t.foes ?? 0), forts: s.totals.forts + (t.forts ?? 0), birds: s.totals.birds + (t.birds ?? 0), eggs: s.totals.eggs + (t.eggs ?? 0), bosses: s.totals.bosses + (t.bosses ?? 0) } })),
      checkpoint: (stage, fort) => set((s) => ({ stage, fort, best: Math.max(s.best, stage) })),
      buyGun: (id) => { const s = get(), g = GUNS.find((x) => x.id === id); if (!g || s.guns.includes(id) || s.coins < g.price) return false; set({ coins: s.coins - g.price, guns: [...s.guns, id], gun: id }); return true; },
      useGun: (id) => { if (get().guns.includes(id)) set({ gun: id }); },
      buyBomb: (id) => { const s = get(), b = BOMBS.find((x) => x.id === id); if (!b || s.coins < b.price) return false; set({ coins: s.coins - b.price, bombs: { ...s.bombs, [id]: (s.bombs[id] ?? 0) + b.pack }, bomb: id }); return true; },
      useBomb: (id) => set({ bomb: id }),
      buyPower: (id) => { const s = get(), p = POWERS.find((x) => x.id === id); if (!p || s.coins < p.price) return false; set({ coins: s.coins - p.price, powers: { ...s.powers, [id]: (s.powers[id] ?? 0) + 1 } }); return true; },
      upgrade: (id) => { const s = get(), lv = s.upgrades[id] ?? 0, c = upCost(lv); if (lv >= MAX_UP || s.coins < c) return false; const up = { ...s.upgrades, [id]: lv + 1 }; set({ coins: s.coins - c, upgrades: up, hearts: id === "hearts" ? Math.min(heartsMax(up.hearts), s.hearts + (heartsMax(up.hearts) - heartsMax(lv))) : s.hearts }); return true; },
      sawTutorial: () => set({ tutorial: true }),
    }),
    { name: "momoblobs-featherbolt", version: 1, storage: createJSONStorage(() => localStorage), merge: (p, c) => { const o = (p ?? {}) as Partial<BoltSave>; return { ...c, ...o, bombs: { ...NO_BOMBS, ...(o.bombs ?? {}) }, powers: { ...NO_POWERS, ...(o.powers ?? {}) }, upgrades: { ...c.upgrades, ...(o.upgrades ?? {}) } }; } },
  ),
);
export function useBoltHydrated() {
  return useSyncExternalStore((cb) => useBolt.persist.onFinishHydration(cb), () => useBolt.persist.hasHydrated(), () => false);
}
