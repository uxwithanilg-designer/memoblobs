// Blockshot Rivals' sound (sfx_rivals_*.mp3 from scripts/gen_rivals_audio.py): a voice for every gun, mags, bolts and
// swaps, blades, throwables and explosions, hits, headshot tinks, kill dings, ricochets and whizzes, hurts, knock-outs
// and respawns, footsteps, slides and jump pads, the agents' powers, every game's cues (flags, zones, the bomb, the VIP,
// bounties, the supply drop), the night's stings (airhorns, round won and lost, match point, kill streaks, first blood,
// the champion's entrance), the crowd (cheers, a roar, an "aww", applause), menu taps and each arena's ambience. Every
// sound in the arena is placed round the camera: panned to its side and quieter far away, so a fight sounds all around.
import { audio, type Sound } from "@/lib/audio";
import type { Ambient } from "./arenas";

export const RIVALS_SFX = [
  "ar", "burst", "kilo", "smg", "shotgun", "sniper", "dmr", "lmg", "pulse", "bow", "paint", "pistol", "cannon", "star", "minigun", "rocket", "popper", "laser",
  "magOut", "magIn", "pump", "bolt", "dry", "swap", "drawBow",
  "slash", "slashHit", "swing", "katana",
  "throw", "bounce", "boom", "boomBig", "flashbang", "smokeHiss", "stick", "shock", "fire", "beep",
  "hit", "head", "armor", "kill", "headKill", "cover", "whiz", "hurt", "hurtBig", "grunt", "down", "respawn", "spawnShield",
  "step", "jump", "land", "slide", "jumpPad", "dash", "jet",
  "ready", "overdrive", "bubble", "blink", "heal", "scan", "airstrikeCall", "jetpack", "cloak", "drone", "zap", "barrage",
  "flagTake", "flagDrop", "flagReturn", "flagCapture", "zoneTick", "zoneTaken", "zoneLost", "plant", "defuse", "bombTick", "bombBeep", "bombBoom",
  "vipHurt", "vipSafe", "bounty", "hillMove", "supplyPlane", "crateLand", "pickup", "healthPack", "powerGun",
  "roundStart", "roundWin", "roundLose", "matchPoint", "stageStart", "stageClear", "streak2", "streak3", "streak5", "streak10", "firstBlood",
  "champIntro", "champDown", "countdown", "go", "horn", "whistle",
  "cheer", "cheerBig", "aww", "crowdRoar", "clap",
  "tap", "open", "buy", "upgrade", "equip",
] as const;
export type RivalsSfx = (typeof RIVALS_SFX)[number];
export const AMBIENT_SFX: Record<Ambient, string[]> = {
  crowd: ["ambCrowd"], city: ["ambCity"], wind: ["ambWind"], gulls: ["ambGulls"], waves: ["ambWaves"], birds: ["ambBirds"], jungle: ["ambJungle"], lava: ["ambLava"],
  drip: ["ambDrip"], hum: ["ambHum"], owl: ["ambOwl"], ice: ["ambIce"], desert: ["ambDesert"], space: ["ambSpace"], gears: ["ambGears"], chimes: ["ambChimes"],
};
const ALL_AMBIENT = [...new Set(Object.values(AMBIENT_SFX).flat())];
export const sfxName = (k: string): Sound => `a:rivals_${k}` as Sound;
export const RIVALS_SOUNDS: Sound[] = [...RIVALS_SFX, ...ALL_AMBIENT].map(sfxName);
/** what the menu and the first seconds of a match need */
export const FIRST_SOUNDS: Sound[] = (["tap", "open", "ar", "smg", "pistol", "hit", "head", "kill", "hurt", "step", "magOut", "magIn", "stageStart", "roundStart", "go", "cheer"] as RivalsSfx[]).map(sfxName);

const GAIN: Partial<Record<RivalsSfx, number>> = {
  ar: 0.34, burst: 0.34, kilo: 0.36, smg: 0.3, dmr: 0.42, lmg: 0.34, pulse: 0.3, pistol: 0.4, cannon: 0.5, minigun: 0.26, shotgun: 0.52, sniper: 0.58, laser: 0.3, star: 0.4, bow: 0.5, paint: 0.45,
  magOut: 0.5, magIn: 0.55, pump: 0.5, bolt: 0.5, dry: 0.5, slash: 0.55, slashHit: 0.6, swing: 0.55, katana: 0.5,
  hit: 0.36, head: 0.5, kill: 0.6, headKill: 0.7, armor: 0.38, cover: 0.3, whiz: 0.35, grunt: 0.42, step: 0.2, pickup: 0.36,
  boom: 0.85, boomBig: 1, bombBoom: 1, flashbang: 0.8, roundStart: 0.9, stageStart: 0.9, stageClear: 0.95, roundWin: 0.9, roundLose: 0.8, champIntro: 1,
  zoneTick: 0.3, bombTick: 0.5, countdown: 0.55, cheer: 0.55, cheerBig: 0.7, aww: 0.5, crowdRoar: 0.6, clap: 0.45, supplyPlane: 0.6,
  tap: 0.42, open: 0.45,
};
const BIG = new Set<RivalsSfx>(["boom", "boomBig", "bombBoom", "flashbang", "sniper", "rocket", "cannon", "roundStart", "roundWin", "roundLose", "stageStart", "stageClear", "champIntro", "champDown", "horn", "firstBlood", "streak10", "cheerBig", "crowdRoar"]);

/** the listener: where the camera is and which way its right side points (set every frame) */
export const ear = { x: 0, y: 0, z: 0, rx: 1, rz: 0 };
export function sfx(k: RivalsSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number } = {}) {
  audio.play(sfxName(k), {
    gain: (GAIN[k] ?? 0.6) * (o.gain ?? 1), pan: o.pan ?? 0, rate: o.rate, delay: o.delay,
    reverb: BIG.has(k) ? 0.32 : 0.1,
    duck: k === "stageClear" || k === "champIntro" || k === "bombBoom" || k === "down" || k === "roundWin" || k === "roundLose",
  });
}
/** a sound somewhere in the arena: panned to its side of the camera, quieter far away */
export function sfxAt(k: RivalsSfx, x: number, y: number, z: number, o: { rate?: number; gain?: number; far?: number } = {}) {
  const dx = x - ear.x, dy = y - ear.y, dz = z - ear.z;
  const d = Math.hypot(dx, dy, dz), far = o.far ?? 40;
  if (d > far * 2.2) return;
  const fall = 1 / (1 + (d / (far * 0.32)) ** 2);
  const side = d > 0.5 ? (dx * ear.rx + dz * ear.rz) / d : 0;
  sfx(k, { pan: Math.max(-0.95, Math.min(0.95, side * 0.92)), rate: o.rate, gain: (o.gain ?? 1) * fall });
}

/** the world round the arena: the crowd's murmur and the place's own sounds, now and then from a random side */
export class Ambience {
  private next = 2; private t = 0; private list: string[] = [];
  set(a: Ambient[]) { this.list = a.flatMap((x) => AMBIENT_SFX[x]); this.next = 2 + Math.random() * 3; this.t = 0; }
  update(dt: number) {
    if (!this.list.length) return;
    this.t += dt;
    if (this.t < this.next) return;
    this.t = 0; this.next = 5 + Math.random() * 7;
    const k = this.list[Math.floor(Math.random() * this.list.length)];
    const side = Math.random() < 0.5 ? -1 : 1;
    audio.play(sfxName(k), { gain: (k === "ambCrowd" ? 0.22 : 0.16) + Math.random() * 0.1, pan: side * (0.3 + Math.random() * 0.65), rate: 0.92 + Math.random() * 0.16, reverb: 0.35, duck: false });
  }
}
