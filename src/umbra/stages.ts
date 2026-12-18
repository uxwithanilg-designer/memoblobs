// Stage plans. A stage is a long war march through one realm (about half an hour at the start, past an hour later):
// a chain of eight to thirteen battles (legs) along a winding road, each a named mission with several waves, and the
// realm's boss at the end. 1200 designed stages (12 realms x 100, the difficulty climbing
// slowly), then endless remix stages that mix realms, factions and missions so the war never ends the same way twice.
import { REALMS, UNIT, realmAt, type Realm, type UnitKind } from "./realms";
import { clamp, hash2, pick, rng, shuffle } from "./rng";

export const DESIGNED_STAGES = 1200;
export type LegKind = "clear" | "hold" | "rescue" | "siege" | "escort" | "horde" | "boss";
export interface Wave { units: [UnitKind, number][]; delay: number; from: number }
export interface Leg { no: number; kind: LegKind; name: string; waves: Wave[]; need: number; len: number; captives: number; towers: number; holdT: number; elite: number }
export interface StagePlan { n: number; name: string; realm: Realm; foe: Realm; legs: Leg[]; diff: number; remix: boolean; seed: number }

const STAGE_A = ["Ashen", "Broken", "Crimson", "Dawn", "Ember", "Frozen", "Gloom", "Hollow", "Iron", "Jade", "Last", "Moon", "Night", "Raven", "Silent", "Thorn", "Umber", "Violet", "Wraith", "Black"];
const STAGE_B = ["March", "Siege", "Crossing", "Pass", "Watch", "Rising", "Gate", "Road", "Vigil", "Uprising", "Reckoning", "Tide", "Front", "Charge", "Line", "Requiem"];
const LEG_N: Record<LegKind, readonly string[]> = {
  clear: ["Clear the camp", "Burn the outpost", "Break the line", "Take the bridge", "Sweep the ridge", "Raid the stockade"],
  hold: ["Hold the banner", "Guard the shrine", "Stand at the gate", "Keep the beacon lit", "Defend the well"],
  rescue: ["Free the captives", "Break the cages", "Save the villagers", "Open the prison carts"],
  siege: ["Topple the towers", "Smash the war drums", "Wreck the siege engines", "Break the totems"],
  escort: ["Guard the relic cart", "Escort the lantern", "Push the soul wagon"],
  horde: ["The great horde", "Endless tide", "Hundred blades", "The black wave"],
  boss: ["The realm lord", "Throne of the realm", "Last stand", "The crowned beast"],
};

export function stageDiff(n: number) { return clamp(0.5 + Math.log2(1 + (n - 1) / 3) * 1.2 + (n - 1) * 0.004, 0, 10); }

export function stagePlan(n: number): StagePlan {
  const remix = n > DESIGNED_STAGES, seed = Math.floor(hash2(n, remix ? 733 : 29) * 1e9) + n * 97;
  const R = rng(seed), diff = remix ? clamp(8.4 + R() * 1.6, 0, 10) : stageDiff(n);
  const realm = remix ? pick(R, REALMS) : realmAt(n - 1);
  // remix stages often bring another realm's army into this land
  const foe = remix && R() < 0.5 ? pick(R, REALMS) : realm;
  const nLegs = n === 1 ? 8 : clamp(8 + Math.floor(diff / 2) + (remix && R() < 0.5 ? 1 : 0), 8, 13);
  const pool: LegKind[] = n === 1 ? ["clear", "rescue", "hold", "siege"] : n <= 3 ? ["clear", "rescue", "hold", "siege"] : ["clear", "hold", "rescue", "siege", "escort", "horde", "clear", "siege"];
  const mids: LegKind[] = [];
  let bag = shuffle(R, [...pool]);
  for (let guard = 0; mids.length < nLegs - 2 && guard < 200; guard++) {
    if (!bag.length) bag = shuffle(R, [...pool]);
    const k = bag.pop()!;
    // never the same mission twice in a row (when the bag holds something else)
    if (mids.length && mids[mids.length - 1] === k && bag.some((b) => b !== k)) { bag.unshift(k); continue; }
    mids.push(k);
  }
  const kinds: LegKind[] = ["clear", ...mids, "boss"];
  const units = foe.faction.units;
  const legs: Leg[] = kinds.map((kind, i) => {
    const d = clamp(diff + i * 0.3, 0, 10);
    // the army: early stages are goblin squads, late stages are whole battalions with giants
    const size = Math.round(clamp((50 + d * 20) * (kind === "horde" ? 1.8 : kind === "boss" ? 0.6 : kind === "hold" ? 1.3 : 1) * (0.9 + R() * 0.25), 36, 340));
    const nWaves = kind === "hold" || kind === "horde" ? 5 + Math.floor(d / 2.5) : kind === "boss" ? 5 : 4 + Math.floor(d / 3) + (R() < 0.4 ? 1 : 0);
    const waves: Wave[] = [];
    for (let w = 0; w < nWaves; w++) {
      const share = Math.max(4, Math.round(size / nWaves));
      const mix: [UnitKind, number][] = [];
      let left = share;
      // the first unit type is the backbone, then the faction's specials join as the stage gets harder
      const types = units.filter((u, k) => k < 2 + Math.floor(d / 2.5) || u === "grunt");
      for (const u of shuffle(R, [...types])) {
        if (left <= 0) break;
        const weight = u === "giant" ? 0.06 : u === "brute" || u === "knight" ? 0.18 : u === "rider" ? 0.15 : u === "mage" || u === "archer" ? 0.2 : 0.5;
        const c = u === units[0] ? Math.max(1, Math.round(share * 0.45)) : Math.min(left, Math.max(u === "giant" ? (d > 4 ? 1 : 0) : 1, Math.round(share * weight * (0.7 + R() * 0.6))));
        if (c > 0) { mix.push([u, Math.min(c, left)]); left -= c; }
      }
      if (left > 0) mix.push([units[0], left]);
      waves.push({ units: mix, delay: w === 0 ? 0 : kind === "hold" || kind === "horde" ? 8 + R() * 5 : 5, from: R() });
    }
    const len = kind === "boss" ? 80 : Math.round(clamp(180 + d * 16 + R() * 60, 180, 420));
    return {
      no: i + 1, kind, name: pick(R, LEG_N[kind]), waves, len,
      need: kind === "hold" ? 1 : kind === "rescue" ? clamp(3 + Math.floor(d / 3), 3, 7) : kind === "siege" ? clamp(3 + Math.floor(d / 3), 3, 7) : 0,
      captives: kind === "rescue" ? clamp(3 + Math.floor(d / 3), 3, 7) : 0,
      towers: kind === "siege" ? clamp(3 + Math.floor(d / 3), 3, 7) : 0,
      holdT: kind === "hold" ? Math.round(120 + d * 10) : 0,
      elite: 1 + Math.floor(d / 3) + (kind === "horde" ? 1 : 0),
    };
  });
  return { n, name: `The ${pick(R, STAGE_A)} ${pick(R, STAGE_B)}`, realm, foe, legs, diff, remix, seed };
}

/** about how long a stage takes, for the stage card */
export function stageMinutes(p: StagePlan) {
  let m = 0;
  for (const l of p.legs) { let u = 0; for (const w of l.waves) for (const [k, c] of w.units) u += c * (UNIT[k].hp / 60); m += l.kind === "boss" ? 6 : 1.5 + l.len / 80 + u / 20 + l.holdT / 50; }
  return Math.max(20, Math.round(m * 0.45));
}
