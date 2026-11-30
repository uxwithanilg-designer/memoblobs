// Blockfire Raiders' sound: the effects (sfx_raid_*.mp3 from scripts/gen_raid_audio.py) — every gun with its own
// voice (the rifle's crack, the SMGs' buzz, the minigun's spin-up and roar, plasma bolts, the long rifle's boom, the
// flamer's roar, the scattergun, rockets, the arc gun's crackle, the railgun's charge), reloads, grenades, blasts and
// collapsing walls, hits and critical hits, each monster's growl, rattle, hiss, hop, wail, stomp and death, the nests'
// throb, gates opening, the beacon charging, cages opening, the rift's pulse and its sealing, a boss's roar — placed
// around the camera: each sound is panned to where it happens and fades with distance, so the fight sounds all
// around you. Each world adds its ambience from random sides.
import { audio, type Sound } from "@/lib/audio";
import type { Ambient } from "./worlds";

export const RAID_SFX = [
  "rifle", "smg", "minigun", "spin", "plasma", "sniper", "flamer", "shotgun", "rocket", "arc", "rail", "dry", "reload", "reloadDone", "swap",
  "hit", "crit", "chip", "breakSoft", "breakWood", "breakStone", "breakGlass", "breakMetal", "boom", "boomBig", "collapse", "crumble",
  "throw", "fuse", "dash", "shieldUp", "shieldHit", "shieldDown", "turret", "turretFire", "mark", "nova",
  "groan", "rattle", "bow", "slimeHop", "slimeSplit", "hiss", "leap", "boomcapFuse", "hexCast", "hexOrb", "roar", "charge", "flap", "wail", "stomp", "crabSnap",
  "enemyDie", "enemyDieBig", "spawn", "eliteRoar", "bossRoar", "bossDie",
  "nestHit", "nestDie", "gateOpen", "coreHit", "coreCharge", "coreDone", "cageOpen", "thanks", "cell", "ringTick", "ringCapture", "riftPulse", "riftSeal", "waveStart", "zoneClear", "card",
  "coin", "gem", "ammo", "grenade", "health", "crate", "power",
  "hurt", "down", "revive", "jump", "land", "go", "stageStart", "clear", "worldClear", "whoosh", "tap", "open", "buy", "upgrade", "supply", "warn",
] as const;
export type RaidSfx = (typeof RAID_SFX)[number];
export const AMBIENT_SFX: Record<Ambient, string[]> = {
  birds: ["birdA", "birdB"], wind: ["wind"], gulls: ["gull"], owl: ["owl"], crickets: ["crickets"], lava: ["lava"], bubbles: ["bubbles"],
  drips: ["drip"], chimes: ["chimes"], frogs: ["frog"], gears: ["gears"], beeps: ["beeps"], crows: ["crow"], drums: ["drums"], waves: ["waves"],
};
const ALL_AMBIENT = [...new Set(Object.values(AMBIENT_SFX).flat())];
export const sfxName = (k: string): Sound => `a:raid_${k}` as Sound;
export const RAID_SOUNDS: Sound[] = [...RAID_SFX, ...ALL_AMBIENT].map(sfxName);
/** the sounds the first seconds of play need */
export const FIRST_SOUNDS: Sound[] = (["rifle", "smg", "reload", "hit", "crit", "groan", "spawn", "enemyDie", "breakSoft", "breakWood", "coin", "go", "stageStart", "tap", "open", "jump", "land", "waveStart"] as RaidSfx[]).map(sfxName);

const GAIN: Partial<Record<RaidSfx, number>> = {
  rifle: 0.3, smg: 0.2, minigun: 0.2, spin: 0.35, plasma: 0.3, flamer: 0.22, arc: 0.2, chip: 0.32, hit: 0.42, crit: 0.55, coin: 0.38,
  jump: 0.3, land: 0.32, flap: 0.3, groan: 0.45, rattle: 0.4, hiss: 0.42, slimeHop: 0.35, ringTick: 0.3, turretFire: 0.25,
  boom: 0.95, boomBig: 1, collapse: 0.85, crumble: 0.5, enemyDie: 0.5, tap: 0.4, open: 0.45, clear: 0.9, worldClear: 0.95,
  stageStart: 0.75, zoneClear: 0.85, gateOpen: 0.8, bossRoar: 1, bossDie: 1, riftSeal: 1, waveStart: 0.7, card: 0.6,
};

/** listener: where the camera is and which way its right side points (set every frame) */
export const ear = { x: 0, y: 0, z: 0, rx: 1, rz: 0 };
export function sfx(k: RaidSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number } = {}) {
  audio.play(sfxName(k), {
    gain: (GAIN[k] ?? 0.62) * (o.gain ?? 1), pan: o.pan ?? 0, rate: o.rate, delay: o.delay,
    reverb: k === "boom" || k === "boomBig" || k === "collapse" || k === "bossRoar" || k === "roar" || k === "riftSeal" || k === "bossDie" || k === "gateOpen" ? 0.32 : 0.12,
    duck: k === "clear" || k === "worldClear" || k === "bossRoar" || k === "riftSeal" || k === "bossDie",
  });
}
/** a sound somewhere in the world: panned to its side of the camera, quieter far away */
export function sfxAt(k: RaidSfx, x: number, y: number, z: number, o: { rate?: number; gain?: number; far?: number } = {}) {
  const dx = x - ear.x, dy = y - ear.y, dz = z - ear.z;
  const d = Math.hypot(dx, dy, dz);
  const far = o.far ?? 34;
  if (d > far * 1.6) return;
  const fall = 1 / (1 + (d / (far * 0.35)) ** 2);
  const side = d > 0.5 ? (dx * ear.rx + dz * ear.rz) / d : 0;
  sfx(k, { pan: Math.max(-0.95, Math.min(0.95, side * 0.9)), rate: o.rate, gain: (o.gain ?? 1) * fall });
}

/** the world around you: a call now and then from a random side */
export class Ambience {
  private next = 2; private t = 0; private list: string[] = [];
  set(a: Ambient[]) { this.list = a.flatMap((x) => AMBIENT_SFX[x]); this.next = 2 + Math.random() * 3; this.t = 0; }
  update(dt: number) {
    if (!this.list.length) return;
    this.t += dt;
    if (this.t < this.next) return;
    this.t = 0; this.next = 6 + Math.random() * 9;
    const k = this.list[Math.floor(Math.random() * this.list.length)];
    const side = Math.random() < 0.5 ? -1 : 1;
    audio.play(sfxName(k), { gain: 0.14 + Math.random() * 0.14, pan: side * (0.3 + Math.random() * 0.65), rate: 0.92 + Math.random() * 0.16, reverb: 0.35, duck: false });
  }
}
