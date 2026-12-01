// Skybrawl Aces' sounds. The effects (sfx_brawl_*.mp3, synthesised by scripts/gen_brawl_audio.py): machine guns,
// cannons, the gatling, scatter flak, the lance, lightning and the sunbeam, rockets and swarms, bombs, explosions,
// splashes, flak, hits (and the "ping" of your bullets landing), balloons popping, planes going down, crashes, coins,
// rings, lives, repairs, power-ups, the warnings, flips and rolls, round and stage fanfares, the boss and ace horns
// and the menu sounds — placed left or right by where they happen. The engine is a live synth on the site's sound
// engine: a propeller's throaty drone with the blades' beat (or a jet's roar), its pitch following your speed.
import { audio, type Sound } from "@/lib/audio";
import { isPhone } from "@/lib/perf";

export const BRAWL_SFX = [
  "gun_mg", "gun_mg2", "gun_cannon", "gun_buzz", "gun_scatter", "gun_lance", "gun_tesla", "gun_beam", "rocket", "swarm", "bolt", "bomb", "boom", "boom_big",
  "splash", "flak", "hit", "hurt", "ping", "pop", "down", "crash", "coin", "ring", "life", "repair", "power", "ammo", "shield", "turbo", "flip", "roll",
  "warn", "pullup", "respawn", "round", "round_clear", "stage_clear", "fail", "start", "boss", "ace", "kill", "streak", "tap", "open", "buy", "upgrade", "equip", "whoosh",
] as const;
export type BrawlSfx = (typeof BRAWL_SFX)[number];
export const sfxName = (k: string): Sound => `a:brawl_${k}` as Sound;
export const BRAWL_SOUNDS: Sound[] = BRAWL_SFX.map(sfxName);
export const UI_SOUNDS: Sound[] = (["tap", "open", "buy", "upgrade", "equip", "start", "coin"] as const).map(sfxName);

const GAIN: Partial<Record<BrawlSfx, number>> = { gun_mg: 0.26, gun_mg2: 0.24, gun_buzz: 0.22, gun_cannon: 0.4, gun_scatter: 0.4, gun_lance: 0.3, coin: 0.36, ring: 0.6, flak: 0.45, hit: 0.35, ping: 0.32, boom: 0.75, boom_big: 1, stage_clear: 0.95, round_clear: 0.85, tap: 0.4, warn: 0.55, whoosh: 0.5 };
export function sfx(k: BrawlSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number } = {}) {
  const big = k === "boom_big" || k === "stage_clear" || k === "boss" || k === "ace" || k === "crash";
  audio.play(sfxName(k), { gain: (GAIN[k] ?? 0.65) * (o.gain ?? 1), pan: o.pan ?? 0, rate: o.rate, delay: o.delay, reverb: big ? 0.3 : 0.06, duck: k === "stage_clear" || k === "round_clear" });
}

/** the engine: a live drone on the site's effects bus */
export class Engine {
  private ctx: AudioContext | null = null; private out: GainNode | null = null;
  private o1: OscillatorNode | null = null; private o2: OscillatorNode | null = null; private lfo: OscillatorNode | null = null; private lp: BiquadFilterNode | null = null;
  private jet = false; on = false;
  start(jet: boolean) {
    if (this.on) this.stop();
    const c = audio.ensure(); const dest = audio.sfxOut; if (!c || !dest) return;
    this.ctx = c; this.jet = jet; this.on = true;
    const out = c.createGain(); out.gain.value = 0.0001; out.connect(dest); this.out = out;
    const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = jet ? 900 : 520; lp.Q.value = 2; lp.connect(out); this.lp = lp;
    // the blades' beat: the drone's loudness throbs at the propeller's rate
    const am = c.createGain(); am.gain.value = 0.6; am.connect(lp);
    const o1 = c.createOscillator(); o1.type = "sawtooth"; o1.frequency.value = jet ? 160 : 62; o1.connect(am); o1.start(); this.o1 = o1;
    if (!isPhone()) { const o2 = c.createOscillator(); o2.type = jet ? "sawtooth" : "square"; o2.frequency.value = jet ? 161 : 31.3; const g2 = c.createGain(); g2.gain.value = 0.5; o2.connect(g2); g2.connect(am); o2.start(); this.o2 = o2; }
    const lfo = c.createOscillator(); lfo.frequency.value = jet ? 3 : 24; const lg = c.createGain(); lg.gain.value = jet ? 0.08 : 0.35; lfo.connect(lg); lg.connect(am.gain); lfo.start(); this.lfo = lfo;
    out.gain.setTargetAtTime(0.06, c.currentTime + 0.05, 0.4);
  }
  /** speed 0..2 (1 = cruise), turbo 0..1, loud 0..1 (quieter in cinematics) */
  set(speed: number, turbo: number, loud = 1) {
    const c = this.ctx; if (!c || !this.on) return;
    const t = c.currentTime, k = Math.max(0.4, speed) * (1 + turbo * 0.3);
    this.o1?.frequency.setTargetAtTime((this.jet ? 150 : 56) * k, t, 0.2);
    this.o2?.frequency.setTargetAtTime((this.jet ? 151.5 : 28.4) * k, t, 0.2);
    this.lfo?.frequency.setTargetAtTime((this.jet ? 3 : 22) * k, t, 0.2);
    this.lp?.frequency.setTargetAtTime((this.jet ? 800 : 480) * (0.8 + k * 0.4) + turbo * 600, t, 0.2);
    this.out?.gain.setTargetAtTime((0.045 + turbo * 0.03) * loud, t, 0.25);
  }
  stop() {
    const c = this.ctx, out = this.out; this.on = false;
    if (c && out) { out.gain.setTargetAtTime(0.0001, c.currentTime, 0.1); const nodes = [this.o1, this.o2, this.lfo]; window.setTimeout(() => { for (const n of nodes) { try { n?.stop(); n?.disconnect(); } catch { /* gone */ } } try { out.disconnect(); } catch { /* gone */ } }, 600); }
    this.o1 = this.o2 = this.lfo = null; this.out = null; this.lp = null;
  }
}
