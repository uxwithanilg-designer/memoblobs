// Vaultstrike progress on this device: the stage and sector you're on (saved at every checkpoint, so leave mid-mission
// and you come back to the same sector), coins, gems, hearts, the guns you own and the two you carry, cube bombs and
// stored powers, upgrades, the Vaultstrikers you've unlocked and the one you play, settings (look speed, auto-fire, aim
// assist, field of view), whether you've seen the how-to, and a few totals for the stats line.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { BOMBS, GUNS, HEROES, MAX_UP, POWERS, START_HEARTS, heartsMax, upCost, type BombId, type GunId, type HeroId, type PowerId, type UpgradeId } from "./data";

export type Totals = { kills: number; heads: number; coins: number; bosses: number; stages: number; deaths: number; gems: number; shots: number };
export interface Settings { sens: number; autoFire: boolean; assist: boolean; fov: number; invert: boolean }
interface VaultSave {
  stage: number; room: number; coins: number; gems: number; hearts: number;
  guns: GunId[]; primary: GunId; secondary: GunId; bomb: BombId; bombs: Record<BombId, number>; powers: Record<PowerId, number>;
  upgrades: Record<UpgradeId, number>; hero: HeroId; heroes: HeroId[]; tutorial: boolean; best: number; totals: Totals; settings: Settings;
}
interface VaultStore extends VaultSave {
  setCoins: (n: number) => void; setGems: (n: number) => void; setHearts: (n: number) => void; setBombs: (b: Record<BombId, number>) => void; setPowers: (p: Record<PowerId, number>) => void;
  addTotals: (t: Partial<Totals>) => void; checkpoint: (stage: number, room: number) => void;
  buyGun: (id: GunId) => boolean; equip: (id: GunId, slot: 0 | 1) => void; buyBomb: (id: BombId) => boolean; useBomb: (id: BombId) => void; buyPower: (id: PowerId) => boolean;
  upgrade: (id: UpgradeId) => boolean; buyHero: (id: HeroId) => boolean; useHero: (id: HeroId) => void; sawTutorial: () => void; jumpTo: (stage: number) => void; setSettings: (s: Partial<Settings>) => void;
}
const NO_BOMBS = Object.fromEntries(BOMBS.map((b) => [b.id, 0])) as Record<BombId, number>;
const NO_POWERS = Object.fromEntries(POWERS.map((p) => [p.id, 0])) as Record<PowerId, number>;
const FRESH: VaultSave = {
  stage: 1, room: 0, coins: 0, gems: 0, hearts: START_HEARTS,
  guns: ["blip", "pulse"], primary: "pulse", secondary: "blip", bomb: "frag", bombs: { ...NO_BOMBS, frag: 4, frost: 1 }, powers: { ...NO_POWERS, overdrive: 1, shield: 1, jetpack: 1 },
  upgrades: { health: 0, hearts: 0, damage: 0, reload: 0, ammo: 0, speed: 0, jump: 0, magnet: 0, bombs: 0, armor: 0 }, hero: "pixa", heroes: ["pixa"], tutorial: false, best: 1,
  totals: { kills: 0, heads: 0, coins: 0, bosses: 0, stages: 0, deaths: 0, gems: 0, shots: 0 }, settings: { sens: 1, autoFire: true, assist: true, fov: 78, invert: false },
};
export const useVault = create<VaultStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      setGems: (n) => set({ gems: Math.max(0, Math.floor(n)) }),
      setHearts: (n) => set((s) => ({ hearts: Math.max(0, Math.min(heartsMax(s.upgrades.hearts, s.hero), n)) })),
      setBombs: (b) => set({ bombs: { ...NO_BOMBS, ...b } }),
      setPowers: (p) => set({ powers: { ...NO_POWERS, ...p } }),
      addTotals: (t) => set((s) => { const o = { ...s.totals }; for (const k of Object.keys(o) as (keyof Totals)[]) o[k] += t[k] ?? 0; return { totals: o }; }),
      checkpoint: (stage, room) => set((s) => ({ stage, room, best: Math.max(s.best, stage) })),
      buyGun: (id) => { const s = get(), g = GUNS.find((x) => x.id === id); if (!g || s.guns.includes(id) || s.coins < g.price) return false; set({ coins: s.coins - g.price, guns: [...s.guns, id], primary: id, secondary: s.primary === id ? s.secondary : s.primary }); return true; },
      equip: (id, slot) => { const s = get(); if (!s.guns.includes(id)) return; if (slot === 0) set({ primary: id, secondary: s.secondary === id ? s.primary : s.secondary }); else set({ secondary: id, primary: s.primary === id ? s.secondary : s.primary }); },
      buyBomb: (id) => { const s = get(), b = BOMBS.find((x) => x.id === id); if (!b || s.coins < b.price) return false; set({ coins: s.coins - b.price, bombs: { ...s.bombs, [id]: (s.bombs[id] ?? 0) + b.pack }, bomb: id }); return true; },
      useBomb: (id) => set({ bomb: id }),
      buyPower: (id) => { const s = get(), p = POWERS.find((x) => x.id === id); if (!p || s.coins < p.price) return false; set({ coins: s.coins - p.price, powers: { ...s.powers, [id]: (s.powers[id] ?? 0) + 1 } }); return true; },
      upgrade: (id) => { const s = get(), lv = s.upgrades[id] ?? 0, c = upCost(lv); if (lv >= MAX_UP || s.coins < c) return false; const up = { ...s.upgrades, [id]: lv + 1 }; set({ coins: s.coins - c, upgrades: up, hearts: id === "hearts" ? Math.min(heartsMax(up.hearts, s.hero), s.hearts + 1) : s.hearts }); return true; },
      buyHero: (id) => {
        const s = get(), h = HEROES.find((x) => x.id === id); if (!h || s.heroes.includes(id)) return false;
        if (h.gems > 0) { if (s.gems < h.gems) return false; set({ gems: s.gems - h.gems, heroes: [...s.heroes, id], hero: id }); return true; }
        if (s.coins < h.price) return false; set({ coins: s.coins - h.price, heroes: [...s.heroes, id], hero: id }); return true;
      },
      useHero: (id) => { if (get().heroes.includes(id)) set((s) => ({ hero: id, hearts: Math.min(Math.max(s.hearts, 1), heartsMax(s.upgrades.hearts, id)) })); },
      sawTutorial: () => set({ tutorial: true }),
      jumpTo: (stage) => set((s) => (stage <= s.best ? { stage, room: 0 } : {})),
      setSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
    }),
    {
      name: "momoblobs-vaultstrike", version: 1, storage: createJSONStorage(() => localStorage),
      merge: (p, c) => { const o = (p ?? {}) as Partial<VaultSave>; return { ...c, ...o, bombs: { ...NO_BOMBS, ...(o.bombs ?? {}) }, powers: { ...NO_POWERS, ...(o.powers ?? {}) }, upgrades: { ...c.upgrades, ...(o.upgrades ?? {}) }, totals: { ...c.totals, ...(o.totals ?? {}) }, settings: { ...c.settings, ...(o.settings ?? {}) } }; },
    },
  ),
);
export function useVaultHydrated() {
  return useSyncExternalStore((cb) => useVault.persist.onFinishHydration(cb), () => useVault.persist.hasHydrated(), () => false);
}
