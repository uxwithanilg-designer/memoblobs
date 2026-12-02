// Cubeland Commando's sound (sfx_commando_*.mp3 from scripts/gen_commando_audio.py): a voice for every gun (the
// pistol's snap, the SMG's buzz, the shotgun's boom, the rifle's crack, the twin peppers, the sniper's thunderclap,
// the LMG's thump, the pumpkin popper, the crystal lance's chime-crackle, the frostbite's hiss, the lava hose's roar,
// the thunder rail, the minigun, the bazooka, the star laser and the TNT cannon), mags out and in, the pump, the dry
// click, the knife's swish and thunk, grenades and three sizes of explosion, fire, ice, sparks and the rift orb; hits,
// headshots, armour and cover; the Legion's grunts, growls, moans, bone rattles, hisses, squishes, flaps, rumbles,
// bowstrings, fireballs, hexes, fuses, blinks and digging; mobs popping into blocks; boss roars, slams and stomps; the
// commando's hurts, heals, jumps, landings, dashes and slams; gems, hearts, power weapons and power-ups; totems
// waking, rifts cracking and sealing, villagers freed and safe, the bell, lanterns, the minecart's rumble, TNT
// ticking and defused, the Blight's burn and the purify chime; wave horns and clears, phase and stage stings, champions
// and bosses arriving; menu taps; and the regions' ambience. Every sound in the world is placed round the camera:
// panned to its side and quieter far away, so the Legion sounds all around you.
import { audio, type Sound } from "@/lib/audio";
import type { Ambient } from "./worlds";

export const COMMANDO_SFX = [
  "pistol", "smg", "shotgun", "rifle", "twins", "sniper", "lmg", "launcher", "crystal", "frost", "flame", "rail", "minigun", "bazooka", "laser", "tntcannon",
  "magOut", "magIn", "pump", "dry", "knife", "knifeHit", "swap", "throw", "bounce", "boom", "boomBig", "boomHuge", "fire", "freeze", "shock", "vortex", "turret",
  "hit", "head", "armor", "cover", "riftHit", "riftSeal",
  "grunt", "growl", "moan", "rattle", "hiss", "squish", "flap", "rumble", "bow", "spit", "hex", "fuse", "blink", "dig", "burst", "claw", "smash", "pop", "poof",
  "bossRoar", "bossSlam", "bossStep", "bossCharge",
  "hurt", "hurtBig", "heal", "jump", "land", "dash", "slam", "ready", "down", "respawn", "step",
  "gem", "heart", "power", "nuke", "x2", "shield",
  "totemStart", "totemOn", "free", "safe", "grab", "alarm", "objDown", "lantern", "cartRoll", "cartArrive", "tntTick", "defuse", "bell", "blightBurn", "purify",
  "waveHorn", "waveClear", "phaseClear", "stageStart", "stageClear", "champ", "bossIntro", "tick", "go",
  "tap", "open", "buy", "upgrade", "equip",
] as const;
export type CommandoSfx = (typeof COMMANDO_SFX)[number];
export const AMBIENT_SFX: Record<Ambient, string[]> = {
  wind: ["ambWind"], rain: ["ambRain"], gulls: ["ambGulls"], crickets: ["ambCrickets"], birds: ["ambBirds"], owl: ["ambOwl"], desert: ["ambDesert"], ice: ["ambIce"],
  chimes: ["ambChimes"], frogs: ["ambFrogs"], crows: ["ambCrows"], lava: ["ambLava"], drip: ["ambDrip"], hum: ["ambHum"], waves: ["ambWaves"], jungle: ["ambJungle"], gears: ["ambGears"], bells: ["ambBells"],
};
const ALL_AMBIENT = [...new Set(Object.values(AMBIENT_SFX).flat())];
export const sfxName = (k: string): Sound => `a:commando_${k}` as Sound;
export const COMMANDO_SOUNDS: Sound[] = [...COMMANDO_SFX, ...ALL_AMBIENT].map(sfxName);
/** what the menu and the first seconds of a stage need */
export const FIRST_SOUNDS: Sound[] = (["tap", "open", "pistol", "smg", "hit", "head", "pop", "poof", "grunt", "growl", "claw", "gem", "stageStart", "waveHorn", "go", "hurt", "step", "magOut", "magIn"] as CommandoSfx[]).map(sfxName);

const GAIN: Partial<Record<CommandoSfx, number>> = {
  pistol: 0.42, smg: 0.3, twins: 0.26, rifle: 0.36, lmg: 0.36, minigun: 0.28, shotgun: 0.55, sniper: 0.6, laser: 0.3, frost: 0.3, flame: 0.32, crystal: 0.4,
  magOut: 0.5, magIn: 0.55, pump: 0.5, dry: 0.5, knife: 0.55, knifeHit: 0.6,
  hit: 0.32, head: 0.5, armor: 0.38, cover: 0.3, pop: 0.45, poof: 0.4, step: 0.2, gem: 0.34,
  grunt: 0.4, growl: 0.42, moan: 0.4, rattle: 0.4, hiss: 0.4, squish: 0.42, flap: 0.35, rumble: 0.5, claw: 0.45, dig: 0.4,
  boom: 0.85, boomBig: 1, boomHuge: 1, bossRoar: 1, bossSlam: 1, waveHorn: 0.85, stageStart: 0.9, stageClear: 0.95, phaseClear: 0.85,
  blightBurn: 0.35, purify: 0.6, cartRoll: 0.4, tntTick: 0.6,
  tap: 0.42, open: 0.45, tick: 0.5,
};
const BIG = new Set<CommandoSfx>(["boom", "boomBig", "boomHuge", "bossRoar", "bossSlam", "rail", "sniper", "bazooka", "tntcannon", "waveHorn", "stageStart", "stageClear", "phaseClear", "bossIntro", "nuke", "slam", "riftSeal", "bell"]);

/** the listener: where the camera is and which way its right side points (set every frame) */
export const ear = { x: 0, y: 0, z: 0, rx: 1, rz: 0 };
export function sfx(k: CommandoSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number } = {}) {
  audio.play(sfxName(k), {
    gain: (GAIN[k] ?? 0.6) * (o.gain ?? 1), pan: o.pan ?? 0, rate: o.rate, delay: o.delay,
    reverb: BIG.has(k) ? 0.32 : 0.1,
    duck: k === "stageClear" || k === "bossIntro" || k === "boomHuge" || k === "nuke" || k === "down",
  });
}
/** a sound somewhere in the valley: panned to its side of the camera, quieter far away */
export function sfxAt(k: CommandoSfx, x: number, y: number, z: number, o: { rate?: number; gain?: number; far?: number } = {}) {
  const dx = x - ear.x, dy = y - ear.y, dz = z - ear.z;
  const d = Math.hypot(dx, dy, dz), far = o.far ?? 40;
  if (d > far * 2.2) return;
  const fall = 1 / (1 + (d / (far * 0.32)) ** 2);
  const side = d > 0.5 ? (dx * ear.rx + dz * ear.rz) / d : 0;
  sfx(k, { pan: Math.max(-0.95, Math.min(0.95, side * 0.92)), rate: o.rate, gain: (o.gain ?? 1) * fall });
}

/** the world round the valley: a call now and then from a random side */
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
