// Throttle Isles' sound (sfx_isles_*.mp3 from scripts/gen_isles_audio.py, plus a live engine): the bike's engine is
// synthesised as you ride — two buzzing oscillators through a throaty filter whose pitch follows the revs, louder on
// the throttle, a roar on nitro, quiet in the air — and everything else is a one-shot placed round the camera: jumps,
// soft and hard landings, a whoosh for every trick and a fanfare when you stick it, crashes and the long fall, coins,
// stars, fuel, nitro, shields, magnets, the boss's roars and the cannons that hit it, checkpoint dings, section gates,
// stage starts and clears, and every hazard's voice (hammers, pistons, sweepers, lasers, fans, fire, rolling barrels,
// falling rocks, crumbling planks), plus the worlds' ambience.
import { audio, type Sound } from "@/lib/audio";
import type { Ambient } from "./worlds";

export const ISLES_SFX = [
  "jump", "land", "landHard", "perfect", "trick", "crash", "fall", "respawn", "skid", "bounce", "boostPad", "crumble", "creak",
  "coin", "star", "fuel", "nitro", "nitroPick", "shield", "magnet", "empty", "warn",
  "cannon", "boom", "bossRoar", "bossHit", "bossDown", "bossSwoop",
  "hammer", "piston", "sweeper", "laser", "fan", "fire", "barrel", "rock",
  "checkpoint", "gate", "gateFail", "stageStart", "stageClear", "go", "combo",
  "tap", "open", "buy", "upgrade", "equip",
] as const;
export type IslesSfx = (typeof ISLES_SFX)[number];
export const AMBIENT_SFX: Record<Ambient, string[]> = {
  wind: ["ambWind"], birds: ["ambBirds"], gulls: ["ambGulls"], crickets: ["ambCrickets"], city: ["ambCity"], lava: ["ambLava"], chimes: ["ambChimes"],
  jungle: ["ambJungle"], owl: ["ambOwl"], thunder: ["ambThunder"], hum: ["ambHum"], desert: ["ambDesert"], ice: ["ambIce"], music: ["ambMusic"],
};
const ALL_AMBIENT = [...new Set(Object.values(AMBIENT_SFX).flat())];
export const sfxName = (k: string): Sound => `a:isles_${k}` as Sound;
export const ISLES_SOUNDS: Sound[] = [...ISLES_SFX, ...ALL_AMBIENT].map(sfxName);
export const FIRST_SOUNDS: Sound[] = (["tap", "open", "jump", "land", "coin", "star", "checkpoint", "stageStart", "go", "crash", "trick", "perfect"] as IslesSfx[]).map(sfxName);

const GAIN: Partial<Record<IslesSfx, number>> = { coin: 0.34, star: 0.6, land: 0.5, skid: 0.35, creak: 0.35, tap: 0.42, open: 0.45, trick: 0.5, stageStart: 0.9, stageClear: 0.95, gate: 0.85, bossRoar: 1, boom: 0.9, cannon: 0.95 };
const BIG = new Set<IslesSfx>(["boom", "cannon", "bossRoar", "bossDown", "stageStart", "stageClear", "gate", "crash"]);
export const ear = { x: 0, y: 0, z: 0, rx: 1, rz: 0 };
export function sfx(k: IslesSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number } = {}) {
  audio.play(sfxName(k), { gain: (GAIN[k] ?? 0.6) * (o.gain ?? 1), pan: o.pan ?? 0, rate: o.rate, delay: o.delay, reverb: BIG.has(k) ? 0.3 : 0.1, duck: k === "stageClear" || k === "bossDown" });
}
export function sfxAt(k: IslesSfx, x: number, y: number, z: number, o: { rate?: number; gain?: number; far?: number } = {}) {
  const dx = x - ear.x, dy = y - ear.y, dz = z - ear.z, d = Math.hypot(dx, dy, dz), far = o.far ?? 45;
  if (d > far * 2.2) return;
  const fall = 1 / (1 + (d / (far * 0.32)) ** 2), side = d > 0.5 ? (dx * ear.rx + dz * ear.rz) / d : 0;
  sfx(k, { pan: Math.max(-0.95, Math.min(0.95, side * 0.92)), rate: o.rate, gain: (o.gain ?? 1) * fall });
}
export class Ambience {
  private next = 2; private t = 0; private list: string[] = [];
  set(a: Ambient[]) { this.list = a.flatMap((x) => AMBIENT_SFX[x]); this.next = 2 + Math.random() * 3; this.t = 0; }
  update(dt: number) {
    if (!this.list.length) return;
    this.t += dt; if (this.t < this.next) return;
    this.t = 0; this.next = 7 + Math.random() * 9;
    const k = this.list[Math.floor(Math.random() * this.list.length)], side = Math.random() < 0.5 ? -1 : 1;
    audio.play(sfxName(k), { gain: 0.16 + Math.random() * 0.12, pan: side * (0.3 + Math.random() * 0.65), rate: 0.92 + Math.random() * 0.16, reverb: 0.35, duck: false });
  }
}

/** the bike's engine, synthesised live on the site's SFX bus (so volume and mute apply) */
export class EngineVoice {
  private ctx: AudioContext | null = null; private a: OscillatorNode | null = null; private b: OscillatorNode | null = null;
  private lp: BiquadFilterNode | null = null; private g: GainNode | null = null; private on = false;
  private lastF = 0; private lastG = 0;
  start(pitch = 1) {
    if (this.on) return;
    const ctx = audio.ensure() as AudioContext | null, out = (audio as unknown as { sfxOut?: AudioNode }).sfxOut;
    if (!ctx || !out) return;
    this.ctx = ctx;
    this.a = ctx.createOscillator(); this.a.type = "sawtooth"; this.a.frequency.value = 40 * pitch;
    this.b = ctx.createOscillator(); this.b.type = "square"; this.b.frequency.value = 40.7 * pitch;
    this.lp = ctx.createBiquadFilter(); this.lp.type = "lowpass"; this.lp.frequency.value = 700; this.lp.Q.value = 2.2;
    this.g = ctx.createGain(); this.g.gain.value = 0;
    const gb = ctx.createGain(); gb.gain.value = 0.45;
    this.a.connect(this.lp); this.b.connect(gb); gb.connect(this.lp); this.lp.connect(this.g); this.g.connect(out);
    this.a.start(); this.b.start(); this.on = true;
  }
  /** revs 0..1, throttle 0..1, air, nitro */
  set(revs: number, throttle: number, air: boolean, nitro: boolean, pitch = 1) {
    if (!this.on || !this.ctx || !this.a || !this.b || !this.lp || !this.g) return;
    const f = (34 + revs * 120 + (nitro ? 18 : 0)) * pitch;
    const g = (0.035 + throttle * 0.05 + (nitro ? 0.03 : 0)) * (air ? 0.55 : 1);
    const t = this.ctx.currentTime;
    if (Math.abs(f - this.lastF) > 0.8) { this.a.frequency.setTargetAtTime(f, t, 0.05); this.b.frequency.setTargetAtTime(f * 1.012, t, 0.05); this.lp.frequency.setTargetAtTime(500 + revs * 1500 + (nitro ? 700 : 0), t, 0.08); this.lastF = f; }
    if (Math.abs(g - this.lastG) > 0.003) { this.g.gain.setTargetAtTime(g, t, 0.08); this.lastG = g; }
  }
  stop() {
    if (!this.on) return;
    try { const t = this.ctx!.currentTime; this.g!.gain.setTargetAtTime(0, t, 0.05); this.a!.stop(t + 0.3); this.b!.stop(t + 0.3); } catch { /* already stopped */ }
    const a = this.a, b = this.b, lp = this.lp, g = this.g;
    setTimeout(() => { try { a?.disconnect(); b?.disconnect(); lp?.disconnect(); g?.disconnect(); } catch { /* gone */ } }, 500);
    this.on = false; this.a = this.b = null; this.lp = null; this.g = null; this.lastF = 0; this.lastG = 0;
  }
}
