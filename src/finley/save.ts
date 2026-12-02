// Finley's Reef Rescue progress on this device: the stage and the room you're on (come back to the same room), coins,
// Finley's outfits, a few journey totals and the play settings.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export interface Outfit { id: string; name: string; band: string; body: string; stripe: string; fin: string; price: number }
export const OUTFITS: Outfit[] = [
  { id: "explorer", name: "Explorer", band: "#e8323e", body: "#29c8c0", stripe: "#ffc23a", fin: "#ffb02a", price: 0 },
  { id: "sunset", name: "Sunset Rider", band: "#7a3ac8", body: "#ff8a4a", stripe: "#fff0a8", fin: "#ff5a6a", price: 400 },
  { id: "royal", name: "Royal Fin", band: "#ffd23f", body: "#5a6ae8", stripe: "#ffffff", fin: "#c8a8ff", price: 900 },
  { id: "jungle", name: "Jungle Scout", band: "#3a8a3a", body: "#c8d84a", stripe: "#5a3a24", fin: "#8ab83a", price: 1500 },
  { id: "ghost", name: "Moonlight", band: "#5af0ff", body: "#d8e8ff", stripe: "#8ab8ff", fin: "#a8d8ff", price: 2400 },
  { id: "ember", name: "Lava Hero", band: "#1a1418", body: "#e8402a", stripe: "#ffd04a", fin: "#ff8a2a", price: 3600 },
];
export const outfitOf = (id: string) => OUTFITS.find((o) => o.id === id) ?? OUTFITS[0];
interface ReefSave { stage: number; room: number; coins: number; outfit: string; outfits: string[]; best: number; rooms: number; bosses: number; fails: number; seenHelp: boolean; cine: boolean; hints: number }
interface ReefStore extends ReefSave {
  setCoins: (n: number) => void; setRoom: (stage: number, room: number) => void; clear: (stage: number, rooms: number, boss: boolean) => void;
  buyOutfit: (id: string) => boolean; pickOutfit: (id: string) => void; sawHelp: () => void; setCine: (on: boolean) => void; fail: () => void; goStage: (n: number) => void; takeHint: () => boolean;
}
const FRESH: ReefSave = { stage: 1, room: 0, coins: 0, outfit: "explorer", outfits: ["explorer"], best: 0, rooms: 0, bosses: 0, fails: 0, seenHelp: false, cine: true, hints: 3 };
export const useReef = create<ReefStore>()(persist((set, get) => ({
  ...FRESH,
  setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
  setRoom: (stage, room) => set((s) => (stage === s.stage ? { room } : {})),
  clear: (stage, rooms, boss) => set((s) => ({ stage: Math.max(s.stage, stage + 1), room: stage >= s.stage ? 0 : s.room, best: Math.max(s.best, stage), rooms: s.rooms + rooms, bosses: s.bosses + (boss ? 1 : 0), hints: Math.max(s.hints, 3) })),
  buyOutfit: (id) => { const s = get(), o = outfitOf(id); if (s.outfits.includes(id) || s.coins < o.price) return false; set({ coins: s.coins - o.price, outfits: [...s.outfits, id], outfit: id }); return true; },
  pickOutfit: (id) => { if (get().outfits.includes(id)) set({ outfit: id }); },
  sawHelp: () => set({ seenHelp: true }), setCine: (on) => set({ cine: on }), fail: () => set((s) => ({ fails: s.fails + 1 })),
  takeHint: () => { const h = get().hints; if (h <= 0) return false; set({ hints: h - 1 }); return true; },
  goStage: (n) => set((s) => (n >= 1 && n <= s.stage ? { stage: n, room: 0 } : {})),
}), { name: "momoblobs-finley", version: 1, storage: createJSONStorage(() => localStorage) }));
export function useReefHydrated() { return useSyncExternalStore((cb) => useReef.persist.onFinishHydration(cb), () => useReef.persist.hasHydrated(), () => false); }
