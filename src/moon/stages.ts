// Moonblade Ninja — the journey's plan. 1,000 designed stages: the twelve lands take turns five stages at a time (so
// the backdrop changes every few stages and each land comes back at a new hour — night, dusk, dawn or storm), the fifth
// stage of every visit ends in that land's boss, and the other four each carry a different target from ten kinds —
// recover the Moon Scrolls, free the villagers, purge a garrison, relight the spirit lanterns, take out lookouts
// unseen, gather moon coins, hunt a general who keeps escaping, outrun a wall of fire, flood or shadow, win the duels,
// and hold a shrine against waves. Every stage is long (8 to 16 sections, each with its own checkpoint shrine and
// its own song) and harder than the one before. After stage 1,000 the journey never ends: remix stages mix lands,
// targets and mutators (blood moon, thick fog, swarms, elite clans, crumbling ground, gales) so it never feels the same.
import { WORLDS, type BossId, type FoeId, type World } from "./worlds";
import { clamp, hash2, rng } from "./util";

export type Mission = "scrolls" | "rescue" | "purge" | "lanterns" | "stealth" | "treasure" | "hunt" | "escape" | "duel" | "defend" | "boss";
export type Mod = "bloodmoon" | "fog" | "swarm" | "elite" | "crumble" | "gale";
export const DESIGNED = 1000;
export const PER_VISIT = 5;
export interface StagePlan {
  n: number; world: World; wi: number; variant: number; mission: Mission; target: number;
  sections: number; secLen: number; d: number; seed: number; foes: FoeId[]; elite: number; boss: BossId | null;
  mods: Mod[]; title: string; brief: string; remix: boolean; general: string;
}
const CYCLE: Mission[] = ["scrolls", "rescue", "purge", "lanterns", "stealth", "treasure", "hunt", "escape", "duel", "defend"];
export const MISSION_LABEL: Record<Mission, string> = {
  scrolls: "Moon Scrolls", rescue: "Rescue", purge: "Purge the Garrison", lanterns: "Spirit Lanterns", stealth: "Silent Blade", treasure: "Moon Coins",
  hunt: "The Hunt", escape: "Escape", duel: "Duels", defend: "Hold the Shrine", boss: "Boss",
};
export const MISSION_ICON: Record<Mission, string> = { scrolls: "📜", rescue: "⛓️", purge: "⚔️", lanterns: "🏮", stealth: "🌑", treasure: "🌕", hunt: "🎯", escape: "🔥", duel: "🗡️", defend: "⛩️", boss: "👹" };
export const MOD_LABEL: Record<Mod, string> = { bloodmoon: "Blood Moon: stronger foes", fog: "Thick Fog", swarm: "Swarm: more foes", elite: "Elite Clan", crumble: "Crumbling Ground", gale: "Gale Winds" };
export const VARIANTS = ["", "Midnight", "Dusk", "Storm"];
const GENERALS = ["General Raikō", "General Tsubaki", "General Gōda", "General Hisame", "General Kurenai", "General Akatora", "General Shiden", "General Yamikaze"];
const TITLE_A: Record<Mission, string[]> = {
  scrolls: ["Scrolls of", "Secrets of", "The Lost Pages of"], rescue: ["Chains of", "The Captives of", "Free"], purge: ["Siege of", "Blades over", "Fall of the Garrison at"],
  lanterns: ["Lanterns of", "Light the Way through", "Spirits of"], stealth: ["Silent Night in", "Shadows over", "Unseen through"], treasure: ["Moon Coins of", "The Hoard of", "Silver Tides of"],
  hunt: ["Hunt in", "The Chase through", "Quarry of"], escape: ["Escape from", "Run from", "Flight through"], duel: ["Duels at", "Steel of", "The Challenge of"],
  defend: ["Hold Fast at", "Guardians of", "The Last Shrine of"], boss: ["Showdown in", "The Lord of", "Reckoning in"],
};
export const BOSS_NAME: Record<BossId, [string, string]> = {
  rival: ["Kurogane", "Master of Shadows"], tengu: ["Hayate", "Tengu Lord of the Peaks"], oni: ["Gōki", "Oni Warlord"], serpent: ["Mizuchi", "Mist Serpent"],
  frost: ["Hyōga", "Frost General"], mech: ["Karakuri Daimyō", "Clockwork Samurai"], kitsune: ["Akane", "Nine-Tailed Fox"], queen: ["Jorōgumo", "Spider Queen"],
  storm: ["Umikiri", "Storm Serpent"], crowking: ["Karasu-ō", "Crow King"], shogun: ["Kuroda", "the Ashen Shogun"], eclipse: ["Kuroda Ascended", "Eclipse Shogun"],
};

export function difficulty(n: number) { return n > DESIGNED ? 1 : Math.pow(clamp((n - 1) / 900, 0, 1), 0.85); }

export function stagePlan(n: number): StagePlan {
  const remix = n > DESIGNED;
  const r = rng(n * 7919 + 13);
  const visit = Math.floor((n - 1) / PER_VISIT);
  const wi = remix ? Math.floor(hash2(n, 3) * WORLDS.length) % WORLDS.length : visit % WORLDS.length;
  const world = WORLDS[wi];
  const variant = remix ? Math.floor(hash2(n, 5) * 4) : Math.floor(visit / WORLDS.length) % 4;
  const d = difficulty(n);
  const isBoss = remix ? n % PER_VISIT === 0 : n % PER_VISIT === 0;
  const before = (n - 1) - Math.floor((n - 1) / PER_VISIT);
  let mission: Mission = isBoss ? "boss" : n === 1 ? "scrolls" : CYCLE[(before * 3 + wi) % CYCLE.length];
  if (remix && !isBoss) mission = CYCLE[Math.floor(hash2(n, 9) * CYCLE.length) % CYCLE.length];
  const mods: Mod[] = [];
  if (remix) { const all: Mod[] = ["bloodmoon", "fog", "swarm", "elite", "crumble", "gale"]; const k = 1 + (hash2(n, 11) < 0.4 ? 1 : 0); for (let i = 0; i < k; i++) { const m = all[Math.floor(hash2(n, 13 + i) * all.length) % all.length]; if (!mods.includes(m)) mods.push(m); } }
  const sections = isBoss ? 5 + Math.floor(d * 5) : 8 + Math.floor(d * 8);
  const secLen = 150 + Math.floor(d * 100);
  const target = targetFor(mission, d, sections);
  const pool = world.foes.slice(0, clamp(3 + Math.floor(d * 6) + (n > 3 ? 1 : 0), 3, world.foes.length));
  const elite = 0.03 + d * 0.18 + (mods.includes("elite") ? 0.2 : 0);
  const general = GENERALS[(n + wi) % GENERALS.length];
  const place = world.short + (variant ? ` · ${VARIANTS[variant]}` : "");
  const title = isBoss ? `${r() < 0.5 ? "Showdown in" : "Reckoning in"} ${world.short}` : `${TITLE_A[mission][Math.floor(r() * 3)]} ${world.short}`;
  return { n, world, wi, variant, mission, target, sections, secLen, d, seed: n * 104729 + 7, foes: pool, elite, boss: isBoss ? world.boss : null, mods, title, brief: briefFor(mission, target, world, general, isBoss ? world.boss : null, place), remix, general };
}

function targetFor(m: Mission, d: number, sections: number) {
  switch (m) {
    case "scrolls": return 3 + Math.floor(d * 2.2);
    case "rescue": return 4 + Math.floor(d * 8);
    case "purge": return 24 + Math.floor(d * 56);
    case "lanterns": return 5 + Math.floor(d * 7);
    case "stealth": return 4 + Math.floor(d * 6);
    case "treasure": return 6 + Math.floor(d * 10);
    case "duel": return 3 + Math.floor(d * 3);
    case "defend": return 3 + Math.floor(d * 3);
    case "hunt": case "escape": case "boss": return 1;
    default: return Math.min(sections, 3);
  }
}
function briefFor(m: Mission, t: number, w: World, general: string, boss: BossId | null, place: string) {
  switch (m) {
    case "scrolls": return `Recover ${t} Moon Scrolls hidden in ${place} to open the Moon Gate.`;
    case "rescue": return `Break the cages and free ${t} captured villagers.`;
    case "purge": return `Cut down ${t} soldiers of the Ashen Clan.`;
    case "lanterns": return `Relight ${t} spirit lanterns with your blade.`;
    case "stealth": return `Take out ${t} lookouts from behind before they ring the alarm.`;
    case "treasure": return `Gather ${t} moon coins across ${place}.`;
    case "hunt": return `Hunt down ${general} — he runs every time he's hurt.`;
    case "escape": return `${w.liquid === "lava" || w.id === "ember" ? "The fire" : w.liquid === "water" ? "The flood" : "The shadow"} is coming — reach the Moon Gate.`;
    case "duel": return `Win ${t} duels against the clan's blade masters.`;
    case "defend": return `Hold the shrine through ${t} waves.`;
    case "boss": { const [nm, ttl] = BOSS_NAME[boss ?? "rival"]; return `Reach the summit and defeat ${nm}, ${ttl}.`; }
  }
}
