// Orbit Up — what every stage is: its galaxy, how hard it is, how many sectors long, how fast the road runs, its
// bonus challenge and whether a boss waits at the end. Stages are long journeys (15 to 20 sectors of about a minute
// each); every 5th sector ends at a guardian planet, stage 25 and 50 of each galaxy end at a boss. After stage 1000
// the remix galaxy mixes two galaxies, chosen by the stage number, so it never runs out.
// Difficulty climbs with every stage: fast over the first galaxies (full difficulty and top speed by stage 300), then
// on, slower, to stage 1000 and through the remix. Inside a stage it climbs again sector by sector. The road speeds up
// sector by sector until the stage's top speed; both the start and the top speed rise with the stage, up to MAX_SPEED.
import { Rng, clamp, hash } from "./core";
import { DESIGNED, GALAXIES, PER } from "./galaxies";

/** the stage where difficulty and top speed reach full */
const FULL = 300;

export type Challenge = "gulp" | "dust" | "comets" | "level" | "careful" | "smash";
export interface StageDef {
  n: number; seed: number;
  /** sky galaxy, road galaxy (the same unless remixed) */
  gal: number; gal2: number; remix: boolean;
  /** 0.1 (stage 1) .. 1 (stage 300) .. 1.15 (stage 1000) .. 1.3 (deep remix) */
  d: number;
  sectors: number;
  /** the road's speed at the start, m/s; it climbs sector by sector to `top` */
  speed: number;
  top: number;
  title: string;
  challenge: Challenge; target: number;
  boss: { name: string; tier: 1 | 2 } | null;
  /** dark stage: only the glow lights the road */
  eclipse: boolean;
  /** floaty jumps */
  lowGrav: boolean;
}

export const CHALLENGE_INFO: Record<Challenge, { icon: string; text: (t: number) => string; tip: string }> = {
  gulp: { icon: "🪐", text: (t) => `Swallow ${t} planets`, tip: "Bonus challenge: swallow smaller planets (green tags). Bigger ones (red tags) knock levels off you." },
  dust: { icon: "✨", text: (t) => `Collect ${t} stardust`, tip: "Bonus challenge: sweep up the stardust trails. Every grain adds levels." },
  comets: { icon: "☄️", text: (t) => `Find ${t} gold comets`, tip: "Bonus challenge: gold comets hide in risky spots. Grab them for a big level boost." },
  level: { icon: "🚀", text: (t) => `Reach level ${t}`, tip: "Bonus challenge: grow your planet to this level before the Star Tower." },
  careful: { icon: "🛡️", text: (t) => `Bump at most ${t} times`, tip: "Bonus challenge: every bump into a bigger planet or a trap counts. Keep it under the limit." },
  smash: { icon: "💎", text: (t) => `Smash ${t} tower blocks`, tip: "Bonus challenge: arrive at the Star Tower big enough to smash through its crystal blocks." },
};
const CYCLE: Challenge[] = ["gulp", "dust", "level", "comets", "smash", "careful", "gulp", "comets", "dust", "level", "smash", "careful"];
const NAMES: Record<Challenge, string[]> = {
  gulp: ["Big Appetite", "Moon Muncher", "Planet Feast", "Gulp Galaxy", "Orbit Snack", "Hungry Hole"],
  dust: ["Stardust Road", "Glitter Trail", "Dust Devil", "Sparkle Sweep", "Shimmer Lane", "Comet Tail"],
  comets: ["Gold Rush", "Comet Hunt", "Shooting Stars", "Treasure Orbit", "Lucky Streak", "Golden Tails"],
  level: ["Grow Up", "Level Climb", "Mass Gain", "Heavyweight", "Big Bang", "Supersize"],
  careful: ["Steady Orbit", "Clean Run", "No Scratches", "Glass Planet", "Light Touch", "Smooth Sailing"],
  smash: ["Tower Breaker", "Crystal Crash", "Star Smasher", "Top Floor", "Shatter Point", "Skyscraper"],
};

/** the fastest the road ever runs, m/s (about 122 km/h) */
export const MAX_SPEED = 34;

export function stageDef(n: number): StageDef {
  n = Math.max(1, Math.floor(n));
  const remix = n > DESIGNED;
  const r = new Rng(hash(n, 0x0b17));
  let gal: number, gal2: number, d: number, local: number;
  if (!remix) {
    gal = Math.floor((n - 1) / PER); gal2 = gal; local = (n - 1) % PER;
    // climbs fast to 1 at stage 300 (about 0.27 at stage 10, 0.5 at 50, 0.65 at 100), then on to 1.15 at stage 1000;
    // a little saw inside each galaxy
    const k = (n - 1) / (FULL - 1);
    const base = k <= 1 ? 0.12 + 0.88 * Math.pow(k, 0.47) : 1 + 0.15 * Math.min(1, (n - FULL) / (DESIGNED - FULL));
    d = clamp(base + (local / PER - 0.5) * 0.05, 0.1, 1.15);
  } else {
    gal = r.int(0, GALAXIES.length - 1);
    gal2 = (gal + r.int(1, GALAXIES.length - 1)) % GALAXIES.length;
    local = (n - 1) % PER;
    d = 1.15 + Math.min(0.15, (n - DESIGNED) / 3000);
  }
  const G = GALAXIES[gal];
  const bossT = local === 24 ? 1 : local === PER - 1 ? 2 : 0;
  const boss = bossT ? { name: G.guardians[bossT - 1], tier: bossT as 1 | 2 } : null;
  const sectors = Math.round(15 + 5 * Math.min(1, d));
  const dd = Math.min(1, d);
  const speed = 16 + 6 * dd + (remix ? 0.5 : 0);
  const top = Math.min(MAX_SPEED, 24 + 9 * dd + (remix ? 1 : 0));
  const challenge = CYCLE[(n * 5 + gal) % CYCLE.length];
  const target =
    challenge === "gulp" ? Math.round(sectors * (7 + 5 * d)) :
    challenge === "dust" ? Math.round(sectors * (34 + 14 * d) / 10) * 10 :
    challenge === "comets" ? Math.max(6, Math.round(sectors * (0.75 + 0.35 * d))) :
    challenge === "level" ? 0 /* set from the expected level when the stage is built */ :
    challenge === "careful" ? Math.max(4, Math.round(14 - 8 * Math.min(1, d))) :
    Math.round(6 + 3 * Math.min(1, d));
  const title = bossT ? boss!.name : r.pick(NAMES[challenge]);
  return {
    n, seed: hash(n, 0x5ee0, 3), gal, gal2, remix, d, sectors, speed, top, title, challenge, target, boss,
    eclipse: n > 8 && n % 9 === 0 && !bossT, lowGrav: n > 12 && n % 13 === 0,
  };
}

export function stageLabel(d: StageDef) {
  return d.remix ? `${GALAXIES[d.gal].name} × ${GALAXIES[d.gal2].name}` : GALAXIES[d.gal].name;
}
