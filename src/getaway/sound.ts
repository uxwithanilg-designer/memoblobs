// Getaway Gunner's sound (sfx_getaway_*.mp3 from scripts/gen_getaway_audio.py): every gun with its own voice (the
// rifle's crack, the twin SMGs' buzz, the heavy gun's thump and spin-up, the launcher's pop, the long rifle's boom,
// the tesla's zap, rockets, the minigun's roar, the railgun's charge, the flak cannon, the Armory's scattergun, hand
// cannon, carbine, auto shotgun, plasma repeater, ion lance and twin rotary, the Inferno's roar, the thunder cannon,
// the sun laser, the cluster mortar, the twin gatling and the Doom Launcher), reloads, the gang's pistols and
// machine guns; bullets on metal, glass and tyres, plates ringing, panels tearing off; three sizes of explosion and
// the clatter of debris; engines revving and bikes whooshing past, tyres screeching, crashes; helicopter rotors and
// drone whine; the crew's abilities; checkpoints, stage starts and clears. Every sound is placed around the camera:
// panned to its side and fainter far away, so the chase sounds all round you. Each world adds its ambience.
import { audio, type Sound } from "@/lib/audio";
import type { Ambient } from "./worlds";

export const GG_SFX = [
  "rifle", "smg", "hmg", "launcher", "marksman", "tesla", "rocket", "minigun", "rail", "flak", "spin", "dry", "reload", "reloadDone", "swap",
  "scatter", "cannon", "carbine", "autoshot", "repeater", "lance", "rotary", "inferno", "thunder", "laser", "mortar", "gatling", "doom",
  "pistol", "enemyMg", "throw",
  "hitMetal", "hitGlass", "hitBody", "crit", "ping", "tirePop", "panelOff", "plateOff",
  "boom", "boomBig", "boomHuge", "debris", "whoosh", "crackle",
  "bike", "car", "rev", "horn", "skid", "crash", "rotor", "drone", "flame",
  "yell", "laugh", "scream", "bossHorn", "warn", "incoming", "bombFall",
  "hurt", "hurtBig", "shieldHit", "repair", "coin", "crate", "power", "equip", "heart", "nitro", "oil", "airstrike", "focus", "emp", "droneUp", "freed", "lockBreak",
  "go", "stageStart", "checkpoint", "sectionStart", "clear", "worldClear", "wrecked", "tap", "open", "buy", "upgrade", "combo",
] as const;
export type GgSfx = (typeof GG_SFX)[number];
export const AMBIENT_SFX: Record<Ambient, string[]> = {
  wind: ["wind"], birds: ["birdA", "birdB"], crows: ["crow"], gulls: ["gull"], waves: ["waves"], frogs: ["frog"], crickets: ["crickets"], owl: ["owl"],
  city: ["siren"], lava: ["lava"], machines: ["clank"], chimes: ["chimes"], drums: ["drums"], howl: ["howl"], insects: ["insects"], hum: ["hum"],
};
const ALL_AMBIENT = [...new Set(Object.values(AMBIENT_SFX).flat())];
export const sfxName = (k: string): Sound => `a:getaway_${k}` as Sound;
export const GG_SOUNDS: Sound[] = [...GG_SFX, ...ALL_AMBIENT].map(sfxName);
/** what the first seconds need */
export const FIRST_SOUNDS: Sound[] = (["rifle", "reload", "hitMetal", "crit", "boom", "debris", "bike", "car", "pistol", "coin", "go", "stageStart", "tap", "open", "whoosh", "tirePop"] as GgSfx[]).map(sfxName);

const GAIN: Partial<Record<GgSfx, number>> = {
  rifle: 0.3, smg: 0.22, hmg: 0.3, minigun: 0.22, tesla: 0.24, flak: 0.4, pistol: 0.32, enemyMg: 0.3, spin: 0.3,
  hitMetal: 0.32, hitGlass: 0.4, hitBody: 0.4, crit: 0.55, ping: 0.38, coin: 0.36, debris: 0.5, crackle: 0.3,
  bike: 0.42, car: 0.45, rev: 0.4, rotor: 0.45, drone: 0.35, skid: 0.45,
  boom: 0.9, boomBig: 1, boomHuge: 1, crash: 0.8, tap: 0.4, open: 0.45, clear: 0.9, worldClear: 0.95,
  stageStart: 0.8, checkpoint: 0.85, sectionStart: 0.7, bossHorn: 1, wrecked: 0.9,
};
const BIG = new Set<GgSfx>(["boom", "boomBig", "boomHuge", "crash", "bossHorn", "airstrike", "rail", "rocket", "clear", "worldClear", "checkpoint"]);

/** the listener: where the camera is and which way its right side points (set every frame) */
export const ear = { x: 0, y: 0, z: 0, rx: 1, rz: 0 };
export function sfx(k: GgSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number } = {}) {
  audio.play(sfxName(k), {
    gain: (GAIN[k] ?? 0.6) * (o.gain ?? 1), pan: o.pan ?? 0, rate: o.rate, delay: o.delay,
    reverb: BIG.has(k) ? 0.3 : 0.1,
    duck: k === "clear" || k === "worldClear" || k === "bossHorn" || k === "boomHuge" || k === "wrecked",
  });
}
/** a sound somewhere in the world: panned to its side of the camera, quieter far away */
export function sfxAt(k: GgSfx, x: number, y: number, z: number, o: { rate?: number; gain?: number; far?: number } = {}) {
  const dx = x - ear.x, dy = y - ear.y, dz = z - ear.z;
  const d = Math.hypot(dx, dy, dz), far = o.far ?? 40;
  if (d > far * 2) return;
  const fall = 1 / (1 + (d / (far * 0.35)) ** 2);
  const side = d > 0.5 ? (dx * ear.rx + dz * ear.rz) / d : 0;
  sfx(k, { pan: Math.max(-0.95, Math.min(0.95, side * 0.9)), rate: o.rate, gain: (o.gain ?? 1) * fall });
}

/** the country around you: a call now and then from a random side */
export class Ambience {
  private next = 2; private t = 0; private list: string[] = [];
  set(a: Ambient[]) { this.list = a.flatMap((x) => AMBIENT_SFX[x]); this.next = 2 + Math.random() * 3; this.t = 0; }
  update(dt: number) {
    if (!this.list.length) return;
    this.t += dt;
    if (this.t < this.next) return;
    this.t = 0; this.next = 7 + Math.random() * 9;
    const k = this.list[Math.floor(Math.random() * this.list.length)];
    const side = Math.random() < 0.5 ? -1 : 1;
    audio.play(sfxName(k), { gain: 0.13 + Math.random() * 0.12, pan: side * (0.3 + Math.random() * 0.65), rate: 0.92 + Math.random() * 0.16, reverb: 0.35, duck: false });
  }
}
