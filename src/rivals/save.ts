// Blockshot Rivals progress on this device: the match night you're on and how far into it you got (leave in the middle
// of a round and come back to the same round, with the score as it was), coins, the Locker upgrades, which agents, guns
// and blades you have, who you play and what you carry, a few career totals, and the play settings (auto-fire, look
// speed, cinematic cameras, which throwable is selected).
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { AGENTS, BLADES, BLADE_IDS, GUNS, NADES, NADE_IDS, NO_LEVELS, PRIMARIES, SECONDARIES, UPGRADES, upgradeCost, type AgentId, type BladeId, type GunId, type Levels, type NadeId, type UpgradeId } from "./gear";

export interface RunProgress { stage: number; round: number; us: number; them: number; extra: number }
interface RivalsSave {
  stage: number; prog: RunProgress | null;
  coins: number; levels: Levels; agent: AgentId; agents: AgentId[]; guns: GunId[]; blades: BladeId[];
  primary: GunId; secondary: GunId; blade: BladeId; nade: NadeId;
  nights: number; best: number; kills: number; wins: number; champs: number; heads: number;
  seenHelp: boolean; autoFire: boolean; sens: number; cine: boolean;
}
interface RivalsStore extends RivalsSave {
  setCoins: (n: number) => void;
  setProgress: (p: RunProgress) => void;
  clear: (stage: number, kills: number, wins: number, champ: boolean, heads: number) => void;
  upgrade: (u: UpgradeId) => boolean;
  buyAgent: (id: AgentId) => boolean; pickAgent: (id: AgentId) => void;
  buyGun: (id: GunId) => boolean; equipGun: (id: GunId) => void;
  buyBlade: (id: BladeId) => boolean; equipBlade: (id: BladeId) => void;
  pickNade: (id: NadeId) => void;
  sawHelp: () => void; setAutoFire: (on: boolean) => void; setSens: (v: number) => void; setCine: (on: boolean) => void;
}
const FRESH: RivalsSave = {
  stage: 1, prog: null, coins: 0, levels: { ...NO_LEVELS }, agent: "nova", agents: ["nova"], guns: ["ar", "zip", "pistol"], blades: ["karambit"],
  primary: "ar", secondary: "pistol", blade: "karambit", nade: "frag",
  nights: 0, best: 0, kills: 0, wins: 0, champs: 0, heads: 0, seenHelp: false, autoFire: true, sens: 1, cine: true,
};
/** agents, guns and blades that join by themselves once you reach their stage */
const joinedAgents = (stage: number, have: AgentId[]) => { const out = [...have]; for (const a of AGENTS) if (a.unlockAt <= stage && !out.includes(a.id)) out.push(a.id); return out; };
const joinedGuns = (stage: number, have: GunId[]) => { const out = [...have]; for (const g of [...PRIMARIES, ...SECONDARIES]) if (GUNS[g].unlockAt <= stage && !out.includes(g)) out.push(g); return out; };
const joinedBlades = (stage: number, have: BladeId[]) => { const out = [...have]; for (const b of BLADE_IDS) if (BLADES[b].unlockAt <= stage && !out.includes(b)) out.push(b); return out; };
export const nadesOpen = (stage: number) => NADE_IDS.filter((n) => NADES[n].unlockAt <= stage);

export const useRivals = create<RivalsStore>()(
  persist(
    (set, get) => ({
      ...FRESH,
      setCoins: (n) => set({ coins: Math.max(0, Math.floor(n)) }),
      setProgress: (p) => set({ prog: { ...p } }),
      clear: (stage, kills, wins, champ, heads) => set((s) => {
        const next = Math.max(s.stage, stage + 1);
        return {
          stage: next, prog: null, agents: joinedAgents(next, s.agents), guns: joinedGuns(next, s.guns), blades: joinedBlades(next, s.blades),
          nights: s.nights + (stage >= s.stage ? 1 : 0), best: Math.max(s.best, stage),
          kills: s.kills + kills, wins: s.wins + wins, champs: s.champs + (champ ? 1 : 0), heads: s.heads + heads,
        };
      }),
      upgrade: (u) => {
        const s = get(), lv = s.levels[u], max = UPGRADES.find((x) => x.id === u)!.max;
        if (lv >= max) return false;
        const cost = upgradeCost(u, lv);
        if (s.coins < cost) return false;
        set({ coins: s.coins - cost, levels: { ...s.levels, [u]: lv + 1 } });
        return true;
      },
      buyAgent: (id) => { const s = get(), a = AGENTS.find((x) => x.id === id); if (!a || s.agents.includes(id) || s.coins < a.price) return false; set({ coins: s.coins - a.price, agents: [...s.agents, id], agent: id }); return true; },
      pickAgent: (id) => { if (get().agents.includes(id)) set({ agent: id }); },
      buyGun: (id) => { const s = get(), g = GUNS[id]; if (!g || s.guns.includes(id)) return false; if (s.coins < g.price && s.stage < g.unlockAt) return false; set({ coins: s.stage >= g.unlockAt ? s.coins : s.coins - g.price, guns: [...s.guns, id] }); return true; },
      equipGun: (id) => { const s = get(); if (!s.guns.includes(id)) return; if (GUNS[id].slot === "primary") set({ primary: id }); else if (GUNS[id].slot === "secondary") set({ secondary: id }); },
      buyBlade: (id) => { const s = get(), b = BLADES[id]; if (s.blades.includes(id)) return false; if (s.coins < b.price && s.stage < b.unlockAt) return false; set({ coins: s.stage >= b.unlockAt ? s.coins : s.coins - b.price, blades: [...s.blades, id], blade: id }); return true; },
      equipBlade: (id) => { if (get().blades.includes(id)) set({ blade: id }); },
      pickNade: (id) => set({ nade: id }),
      sawHelp: () => set({ seenHelp: true }),
      setAutoFire: (on) => set({ autoFire: on }),
      setSens: (v) => set({ sens: Math.max(0.4, Math.min(2.4, v)) }),
      setCine: (on) => set({ cine: on }),
    }),
    {
      name: "momoblobs-rivals", version: 1, storage: createJSONStorage(() => localStorage),
      onRehydrateStorage: () => (s) => { if (s) { s.agents = joinedAgents(s.stage, s.agents ?? ["nova"]); s.guns = joinedGuns(s.stage, s.guns ?? ["ar", "zip", "pistol"]); s.blades = joinedBlades(s.stage, s.blades ?? ["karambit"]); } },
    },
  ),
);
export function useRivalsHydrated() {
  return useSyncExternalStore((cb) => useRivals.persist.onFinishHydration(cb), () => useRivals.persist.hasHydrated(), () => false);
}
