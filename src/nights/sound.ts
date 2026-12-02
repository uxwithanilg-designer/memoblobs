// Last Block Standing's sound (sfx_nights_*.mp3 from scripts/gen_nights_audio.py): a voice for every gun (the blaster's
// snap, the SMG's rattle, the shotgun's boom and pump, the rifle's crack, the twin stingers, the LMG's thump, the
// launcher's pop, the arc caster's crackle, the frost ray's hiss, the flamer's roar, the railgun's charge and shot, the
// plasma cannon, the minigun, rockets, the sun laser and the doom cannon), grenades and three sizes of explosion,
// fire, ice, lightning and a vortex; hits on flesh, headshots, armour and cover, splats and gibs; the horde's groans,
// growls, screams, spits, leaps and claws, brutes and tanks roaring, boomers popping; boss roars, slams and stomps;
// the hero's hurts, heals, jumps, landings, dashes and slams; coins, hearts, power weapons, crates and power-ups;
// generators starting and roaring, nests bursting, beacons lighting, survivors freed and safe, alarms; wave horns and
// clears, phase and stage stings, elites and bosses arriving; menu taps; and the worlds' ambience. Every sound in the
// world is placed round the camera: panned to its side and quieter far away, so the horde sounds all around you.
import { audio, type Sound } from "@/lib/audio";
import type { Ambient } from "./worlds";

export const STAND_SFX = [
  "pistol", "smg", "shotgun", "rifle", "twins", "lmg", "launcher", "arc", "frost", "flame", "rail", "plasma", "minigun", "rocket", "laser", "doom",
  "swap", "throw", "bounce", "boom", "boomBig", "boomHuge", "fire", "freeze", "shock", "vortex", "turret",
  "hit", "head", "armor", "cover", "splat", "gib", "nestHit",
  "groanA", "groanB", "groanC", "growl", "scream", "spit", "acid", "leap", "brute", "tank", "pop", "claw", "crawl",
  "bossRoar", "bossSlam", "bossStep", "bossCharge",
  "hurt", "hurtBig", "heal", "jump", "land", "dash", "slam", "ready", "down", "respawn", "step",
  "coin", "heart", "power", "crate", "nuke", "x2", "shield",
  "genStart", "genOn", "nestPop", "beacon", "free", "safe", "grab", "alarm", "objDown", "capture",
  "waveHorn", "waveClear", "phaseClear", "stageStart", "stageClear", "elite", "bossIntro", "tick", "go",
  "tap", "open", "buy", "upgrade", "equip",
  "fireFeed", "fireHit", "fireCrackle", "fireLow", "fireOut", "fireRoar", "chop", "treeFall", "logPick", "nightfall", "dawn",
  "engine", "rev", "skid", "crash", "carBoom", "horn", "ride", "howl", "cubFree", "cubSafe",
] as const;
export type StandSfx = (typeof STAND_SFX)[number];
export const AMBIENT_SFX: Record<Ambient, string[]> = {
  wind: ["wind"], rain: ["rain"], gulls: ["gulls"], crickets: ["crickets"], city: ["city"], organ: ["organ"], owl: ["owl"], desert: ["desert"], ice: ["ice"],
  machines: ["machines"], chimes: ["chimes"], frogs: ["frogs"], alarm: ["siren"], crows: ["crows"], lava: ["lava"], drip: ["drip"], hum: ["hum"], radio: ["radio"],
};
const ALL_AMBIENT = [...new Set(Object.values(AMBIENT_SFX).flat())];
export const sfxName = (k: string): Sound => `a:nights_${k}` as Sound;
export const STAND_SOUNDS: Sound[] = [...STAND_SFX, ...ALL_AMBIENT].map(sfxName);
/** what the menu and the first seconds of a stage need */
export const FIRST_SOUNDS: Sound[] = (["tap", "open", "pistol", "smg", "hit", "head", "splat", "groanA", "groanB", "claw", "coin", "stageStart", "waveHorn", "go", "hurt", "step"] as StandSfx[]).map(sfxName);

const GAIN: Partial<Record<StandSfx, number>> = {
  pistol: 0.42, smg: 0.3, twins: 0.26, rifle: 0.36, lmg: 0.36, minigun: 0.28, shotgun: 0.55, laser: 0.3, frost: 0.3, flame: 0.32, arc: 0.4,
  hit: 0.32, head: 0.5, armor: 0.38, cover: 0.3, splat: 0.45, gib: 0.55, step: 0.22, coin: 0.36,
  groanA: 0.42, groanB: 0.42, groanC: 0.42, growl: 0.45, claw: 0.45, crawl: 0.35,
  boom: 0.85, boomBig: 1, boomHuge: 1, bossRoar: 1, bossSlam: 1, waveHorn: 0.85, stageStart: 0.9, stageClear: 0.95, phaseClear: 0.85,
  tap: 0.42, open: 0.45, tick: 0.5,
};
const BIG = new Set<StandSfx>(["boom", "boomBig", "boomHuge", "bossRoar", "bossSlam", "rail", "rocket", "doom", "waveHorn", "stageStart", "stageClear", "phaseClear", "bossIntro", "nuke", "slam"]);

/** the listener: where the camera is and which way its right side points (set every frame) */
export const ear = { x: 0, y: 0, z: 0, rx: 1, rz: 0 };
export function sfx(k: StandSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number } = {}) {
  audio.play(sfxName(k), {
    gain: (GAIN[k] ?? 0.6) * (o.gain ?? 1), pan: o.pan ?? 0, rate: o.rate, delay: o.delay,
    reverb: BIG.has(k) ? 0.32 : 0.1,
    duck: k === "stageClear" || k === "bossIntro" || k === "boomHuge" || k === "nuke" || k === "down",
  });
}
/** a sound somewhere in the arena: panned to its side of the camera, quieter far away */
export function sfxAt(k: StandSfx, x: number, y: number, z: number, o: { rate?: number; gain?: number; far?: number } = {}) {
  const dx = x - ear.x, dy = y - ear.y, dz = z - ear.z;
  const d = Math.hypot(dx, dy, dz), far = o.far ?? 40;
  if (d > far * 2.2) return;
  const fall = 1 / (1 + (d / (far * 0.32)) ** 2);
  const side = d > 0.5 ? (dx * ear.rx + dz * ear.rz) / d : 0;
  sfx(k, { pan: Math.max(-0.95, Math.min(0.95, side * 0.92)), rate: o.rate, gain: (o.gain ?? 1) * fall });
}

/** the world around the arena: a call now and then from a random side */
export class Ambience {
  private next = 2; private t = 0; private list: string[] = [];
  set(a: Ambient[]) { this.list = a.flatMap((x) => AMBIENT_SFX[x]); this.next = 2 + Math.random() * 3; this.t = 0; }
  update(dt: number) {
    if (!this.list.length) return;
    this.t += dt;
    if (this.t < this.next) return;
    this.t = 0; this.next = 6 + Math.random() * 8;
    const k = this.list[Math.floor(Math.random() * this.list.length)];
    const side = Math.random() < 0.5 ? -1 : 1;
    audio.play(sfxName(k), { gain: 0.16 + Math.random() * 0.12, pan: side * (0.3 + Math.random() * 0.65), rate: 0.92 + Math.random() * 0.16, reverb: 0.35, duck: false });
  }
}
