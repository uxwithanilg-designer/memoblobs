// Wishwater Isles progress on this device: the stage and phase you're on (saved at the start of every phase, so leave
// mid-stage and you come back to the same phase), coins, lives, bombs, the blasters, bombs and wardrobe pieces you own
// and wear, upgrades, auto-fire, whether you've seen the controls, and a few totals for the stats page.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { BOMBS, GUNS, HATS, MAX_UP, OUTFITS, SKINS, bombCap, upCost, type BombId, type GunId, type HatId, type OutfitId, type SkinId, type UpgradeId } from "./gear";

export const START_LIVES = 3, MAX_LIVES = 5;
export type Totals = { raccoons: number; fish: number; rescued: number; chests: number; bosses: number };
interface WishSave {
  stage: number; phase: number; coins: number; lives: number; bombs: number;
  gun: GunId; guns: GunId[]; bomb: BombId; bombKinds: BombId[];
  skin: SkinId; skins: SkinId[]; outfit: OutfitId; outfits: OutfitId[]; hat: HatId; hats: HatId[];
  upgrades: Record<UpgradeId, number>; tutorial: boolean; autoFire: boolean; best: number; totals: Totals;
}
interface WishStore extends WishSave {
  setCoins: (n: number) => void; setLives: (n: number) => void; setBombs: (n: number) => void; addTotals: (t: Partial<Totals>) => void;
  checkpoint: (stage: number, phase: number) => void;
  buyGun: (id: GunId) => boolean; useGun: (id: GunId) => void; buyBomb: (id: BombId) => boolean; useBomb: (id: BombId) => void;
  buySkin: (id: SkinId) => boolean; useSkin: (id: SkinId) => void; buyOutfit: (id: OutfitId) => boolean; useOutfit: (id: OutfitId) => void; buyHat: (id: HatId) => boolean; useHat: (id: HatId) => void;
  upgrade: (id: UpgradeId) => boolean; restock: () => boolean; sawTutorial: () => void; setAutoFire: (on: boolean) => void;
}
const FRESH: WishSave = {
  stage: 1, phase: 0, coins: 0, lives: START_LIVES, bombs: 3,
  gun: "popper", guns: ["popper"], bomb: "coco", bombKinds: ["coco"],
  skin: "peach", skins: ["peach", "honey", "cocoa"], outfit: "tee", outfits: ["tee"], hat: "sprout", hats: ["sprout"],
  upgrades: { hearts: 0, power: 0, speed: 0, magnet: 0, bombs: 0, coins: 0, armor: 0, jump: 0 }, tutorial: false, autoFire: true, best: 1,
  totals: { raccoons: 0, fish: 0, rescued: 0, chests: 0, bosses: 0 },
};
export const RESTOCK_PRICE = 200;
function buy<K extends string>(s: WishSave, have: K[], id: K, price: number | undefined): Partial<WishSave> | null { if (price === undefined || have.includes(id) || s.coins < price) return null; return { coins: s.coins - price }; }
export const useWish = create<WishStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      setLives: (n) => set({ lives: Math.max(1, Math.min(MAX_LIVES, n)) }),
      setBombs: (n) => set({ bombs: Math.max(0, n) }),
      addTotals: (t) => set((s) => ({ totals: { raccoons: s.totals.raccoons + (t.raccoons ?? 0), fish: s.totals.fish + (t.fish ?? 0), rescued: s.totals.rescued + (t.rescued ?? 0), chests: s.totals.chests + (t.chests ?? 0), bosses: s.totals.bosses + (t.bosses ?? 0) } })),
      checkpoint: (stage, phase) => set((s) => ({ stage, phase, best: Math.max(s.best, stage) })),
      buyGun: (id) => { const s = get(), r = buy(s, s.guns, id, GUNS.find((x) => x.id === id)?.price); if (!r) return false; set({ ...r, guns: [...s.guns, id], gun: id }); return true; },
      useGun: (id) => { if (get().guns.includes(id)) set({ gun: id }); },
      buyBomb: (id) => { const s = get(), r = buy(s, s.bombKinds, id, BOMBS.find((x) => x.id === id)?.price); if (!r) return false; set({ ...r, bombKinds: [...s.bombKinds, id], bomb: id }); return true; },
      useBomb: (id) => { if (get().bombKinds.includes(id)) set({ bomb: id }); },
      buySkin: (id) => { const s = get(), r = buy(s, s.skins, id, SKINS.find((x) => x.id === id)?.price); if (!r) return false; set({ ...r, skins: [...s.skins, id], skin: id }); return true; },
      useSkin: (id) => { if (get().skins.includes(id)) set({ skin: id }); },
      buyOutfit: (id) => { const s = get(), r = buy(s, s.outfits, id, OUTFITS.find((x) => x.id === id)?.price); if (!r) return false; set({ ...r, outfits: [...s.outfits, id], outfit: id }); return true; },
      useOutfit: (id) => { if (get().outfits.includes(id)) set({ outfit: id }); },
      buyHat: (id) => { const s = get(), r = buy(s, s.hats, id, HATS.find((x) => x.id === id)?.price); if (!r) return false; set({ ...r, hats: [...s.hats, id], hat: id }); return true; },
      useHat: (id) => { if (get().hats.includes(id)) set({ hat: id }); },
      upgrade: (id) => { const s = get(), lv = s.upgrades[id] ?? 0, c = upCost(lv); if (lv >= MAX_UP || s.coins < c) return false; set({ coins: s.coins - c, upgrades: { ...s.upgrades, [id]: lv + 1 } }); return true; },
      restock: () => { const s = get(), cap = bombCap(s.upgrades.bombs); if (s.coins < RESTOCK_PRICE || s.bombs >= cap) return false; set({ coins: s.coins - RESTOCK_PRICE, bombs: cap }); return true; },
      sawTutorial: () => set({ tutorial: true }),
      setAutoFire: (on) => set({ autoFire: on }),
    }),
    { name: "momoblobs-wishwater", version: 1, storage: createJSONStorage(() => localStorage) },
  ),
);
export function useWishHydrated() {
  return useSyncExternalStore((cb) => useWish.persist.onFinishHydration(cb), () => useWish.persist.hasHydrated(), () => false);
}
