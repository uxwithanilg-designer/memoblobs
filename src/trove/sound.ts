// Treasure Smash's sound: the effects (sfx_trove_*.mp3 from scripts/gen_trove_audio.py) — the hammer's swing and its
// thud, crack or clang by material, each gun, rockets and bombs, blocks breaking (soil, wood, stone, iron, glass, clay
// pots), walls collapsing, the scanner's sonar ping and the detector's beeps, gold's clink and a diamond's chime, the
// map, the Grand Chest, the guardians' scuttles, flaps, rattles, bites, snaps and stomps — placed around the camera:
// each sound is panned to where it happens and fades with distance, so the dig sounds all around you. Each world adds
// its ambience from random sides.
import { audio, type Sound } from "@/lib/audio";
import type { Ambient } from "./worlds";

export const TROVE_SFX = [
  "swing", "smashSoft", "smashWood", "smashStone", "clang", "chip", "pistol", "smg", "shotgun", "rocket", "laser", "dry", "reload",
  "breakSoft", "breakWood", "breakStone", "breakMetal", "breakGlass", "breakPot", "boom", "boomBig", "collapse", "crumble", "fuse", "throw",
  "gold", "diamond", "reveal", "map", "glint", "scan", "scanHit", "beep", "chestLocked", "chestOpen", "allFound", "vault",
  "coin", "ammo", "bomb", "health", "power", "shield", "shieldPop",
  "scuttle", "flap", "rattle", "mimicBite", "mimicWake", "crabSnap", "stomp", "growl", "enemyDie", "enemyDieBig", "hit", "roar", "urnBreak", "urnSpawn",
  "hurt", "down", "jump", "land", "go", "stageStart", "clear", "worldClear", "whoosh", "tap", "open", "buy", "upgrade", "supply", "warn",
] as const;
export type TroveSfx = (typeof TROVE_SFX)[number];
export const AMBIENT_SFX: Record<Ambient, string[]> = {
  birds: ["birdA", "birdB"], wind: ["wind"], gulls: ["gull"], owl: ["owl"], crickets: ["crickets"], lava: ["lava"], bubbles: ["bubbles"],
  drips: ["drip"], chimes: ["chimes"], frogs: ["frog"], gears: ["gears"], beeps: ["beeps"], crows: ["crow"], drums: ["drums"], waves: ["waves"],
};
const ALL_AMBIENT = [...new Set(Object.values(AMBIENT_SFX).flat())];
export const sfxName = (k: string): Sound => `a:trove_${k}` as Sound;
export const TROVE_SOUNDS: Sound[] = [...TROVE_SFX, ...ALL_AMBIENT].map(sfxName);
/** the sounds the first seconds of play need */
export const FIRST_SOUNDS: Sound[] = (["swing", "smashSoft", "smashWood", "chip", "breakSoft", "breakWood", "breakPot", "gold", "diamond", "reveal", "coin", "go", "stageStart", "tap", "open", "jump", "land", "scan", "beep"] as TroveSfx[]).map(sfxName);

const GAIN: Partial<Record<TroveSfx, number>> = {
  swing: 0.35, chip: 0.4, smashSoft: 0.5, pistol: 0.34, smg: 0.26, laser: 0.22, hit: 0.5, coin: 0.4, glint: 0.32, beep: 0.32, jump: 0.3, land: 0.35,
  scuttle: 0.35, flap: 0.3, boom: 0.95, boomBig: 1, collapse: 0.85, crumble: 0.5, enemyDie: 0.55, tap: 0.4, open: 0.45, clear: 0.9, worldClear: 0.95,
  stageStart: 0.7, gold: 0.7, diamond: 0.75, reveal: 0.7, allFound: 0.95, chestOpen: 1, scan: 0.6,
};

/** listener: where the camera is and which way its right side points (set every frame) */
export const ear = { x: 0, y: 0, z: 0, rx: 1, rz: 0 };
export function sfx(k: TroveSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number } = {}) {
  audio.play(sfxName(k), {
    gain: (GAIN[k] ?? 0.62) * (o.gain ?? 1), pan: o.pan ?? 0, rate: o.rate, delay: o.delay,
    reverb: k === "boom" || k === "boomBig" || k === "collapse" || k === "roar" || k === "chestOpen" || k === "allFound" ? 0.32 : 0.14,
    duck: k === "clear" || k === "worldClear" || k === "roar" || k === "chestOpen" || k === "allFound",
  });
}
/** a sound somewhere in the world: panned to its side of the camera, quieter far away */
export function sfxAt(k: TroveSfx, x: number, y: number, z: number, o: { rate?: number; gain?: number; far?: number } = {}) {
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
    this.t = 0; this.next = 5 + Math.random() * 8;
    const k = this.list[Math.floor(Math.random() * this.list.length)];
    const side = Math.random() < 0.5 ? -1 : 1;
    audio.play(sfxName(k), { gain: 0.16 + Math.random() * 0.16, pan: side * (0.3 + Math.random() * 0.65), rate: 0.92 + Math.random() * 0.16, reverb: 0.35, duck: false });
  }
}
