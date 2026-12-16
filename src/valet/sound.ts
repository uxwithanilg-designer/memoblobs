// Valet Vendetta sounds (sfx_valet_*.mp3, made by scripts/gen_valet_audio.py): doors, ignition, revs, horns, tyre
// screech, handbrake, gears and reverse beeps; bumps, crashes, scrapes and glass; the bay locking in and the perfect
// park; keys and footsteps; every roof gun; mines, oil, spikes, sticky bombs, EMP and smoke; power-ups; coins, hearts,
// crates and cans; the Crusher Watch alarm, being spotted, whistles, gang horns, taunts and wrecks; boss horns, hits,
// flames, mortars and hooks; job and stage fanfares, busted, the clock and the menu — each placed left or right by where
// it happens around the car. The engine's hum and the tyres' squeal are live synths that follow the car every frame.
import { audio, type Sound } from "@/lib/audio";

export const VALET_SFX = [
  "tap", "open", "buy", "equip", "upgrade", "start",
  "door", "ignition", "rev", "horn", "skid", "drift", "handbrake", "gear", "beep", "nitro", "bump", "crash", "scrape", "glass", "cone",
  "park", "perfect", "lock", "keys", "step",
  "smg", "twin", "scatter", "rocket", "zap", "laser", "minigun", "plasma", "ping",
  "drop", "boom", "boom_big", "oil", "spikes", "pop", "emp", "smoke", "stick",
  "power", "shield", "ghost", "slowmo", "wave", "radar", "magnet", "repair",
  "coin", "coins", "heart", "crate", "can",
  "alarm", "spotted", "whistle", "gang_horn", "taunt", "wreck", "ouch",
  "boss", "boss_hit", "boss_down", "flame", "mortar", "swing",
  "job", "job_clear", "fail", "busted", "stage_clear", "new_car", "star", "tick", "bonus", "heart_lost", "travel",
] as const;
export type ValetSfx = (typeof VALET_SFX)[number];
export const sfxName = (k: string): Sound => `a:valet_${k}` as Sound;
export const VALET_SOUNDS: Sound[] = VALET_SFX.map(sfxName);
export const UI_SOUNDS: Sound[] = (["tap", "open", "buy", "equip", "upgrade", "start", "coin"] as const).map(sfxName);

const GAIN: Partial<Record<ValetSfx, number>> = {
  tap: 0.45, coin: 0.26, coins: 0.42, tick: 0.35, step: 0.22, lock: 0.3, keys: 0.4, door: 0.5, beep: 0.3, gear: 0.3,
  smg: 0.3, twin: 0.3, minigun: 0.24, scatter: 0.5, rocket: 0.5, zap: 0.45, laser: 0.4, plasma: 0.6, ping: 0.25,
  skid: 0.35, drift: 0.35, bump: 0.5, crash: 0.8, scrape: 0.4, glass: 0.5, cone: 0.4,
  boom: 0.85, boom_big: 1, wreck: 0.85, alarm: 0.45, whistle: 0.4, gang_horn: 0.45, taunt: 0.45, ouch: 0.4,
  job_clear: 0.85, stage_clear: 0.95, bonus: 0.5, star: 0.5, perfect: 0.8, park: 0.7,
};
let lastAt: Record<string, number> = {};
/** play a sound; the same sound at most every `gap` seconds (so a minigun doesn't stack 24 sounds a second) */
export function sfx(k: ValetSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number; gap?: number } = {}) {
  const now = performance.now() / 1000, gap = o.gap ?? 0.03;
  if (now - (lastAt[k] ?? -9) < gap) return;
  lastAt[k] = now;
  const big = k === "boom_big" || k === "stage_clear" || k === "boss" || k === "boss_down" || k === "job_clear" || k === "boom" || k === "wreck" || k === "perfect";
  audio.play(sfxName(k), { gain: (GAIN[k] ?? 0.65) * (o.gain ?? 1), pan: Math.max(-1, Math.min(1, o.pan ?? 0)), rate: o.rate, delay: o.delay, reverb: big ? 0.28 : 0.08, duck: k === "stage_clear" || k === "job_clear" || k === "boss_down" });
}
export function resetSfx() { lastAt = {}; }

/**
 * the car's live sound: an engine hum (two oscillators through a low-pass, pitch from the speed with gear shifts),
 * a tyre squeal (filtered noise, loud when the car slides) and a soft wind. Routed into the sound engine's effects bus.
 */
export class CarSound {
  private n: { osc: OscillatorNode; osc2: OscillatorNode; g: GainNode; f: BiquadFilterNode; sq: AudioBufferSourceNode; sqG: GainNode; sqF: BiquadFilterNode } | null = null;
  private gear = 0;
  /** speed 0..1 of the top speed, throttle 0..1, slide 0..1, nitro on; returns true on a gear change (for the clunk) */
  update(on: boolean, speed: number, gas: number, slide: number, nitro: boolean, heavy: number): boolean {
    const c = audio.ensure(), out = audio.sfxOut;
    if (!on || !c || !out || audio.isMuted) { this.off(); return false; }
    if (!this.n) {
      try {
        const osc = c.createOscillator(), osc2 = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
        osc.type = "sawtooth"; osc2.type = "square"; f.type = "lowpass"; f.frequency.value = 500; f.Q.value = 3; g.gain.value = 0;
        osc.connect(f); osc2.connect(f); f.connect(g); g.connect(out); osc.start(); osc2.start();
        const nb = c.createBuffer(1, c.sampleRate, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const sq = c.createBufferSource(); sq.buffer = nb; sq.loop = true;
        const sqF = c.createBiquadFilter(); sqF.type = "bandpass"; sqF.frequency.value = 2300; sqF.Q.value = 6;
        const sqG = c.createGain(); sqG.gain.value = 0; sq.connect(sqF); sqF.connect(sqG); sqG.connect(out); sq.start();
        this.n = { osc, osc2, g, f, sq, sqG, sqF };
      } catch { return false; }
    }
    const s = Math.min(1.2, Math.abs(speed)), gear = Math.min(4, Math.floor(s * 5)), rpm = (s * 5 - gear) * 0.6 + 0.35 + gear * 0.05 + gas * 0.08;
    const changed = gear !== this.gear && s > 0.05; this.gear = gear;
    const f0 = (34 + rpm * 70 + (nitro ? 24 : 0)) * (1 - heavy * 0.25), t = c.currentTime;
    this.n.osc.frequency.setTargetAtTime(f0, t, 0.05); this.n.osc2.frequency.setTargetAtTime(f0 * 0.5, t, 0.05);
    this.n.f.frequency.setTargetAtTime(340 + rpm * 900 + gas * 300, t, 0.08);
    this.n.g.gain.setTargetAtTime(0.022 + Math.min(1, s) * 0.026 + gas * 0.01, t, 0.1);
    this.n.sqG.gain.setTargetAtTime(Math.min(1, slide) * 0.07, t, 0.05);
    this.n.sqF.frequency.setTargetAtTime(1900 + slide * 900, t, 0.1);
    return changed;
  }
  off() {
    if (!this.n) return; const n = this.n; this.n = null;
    try { const c = audio.ensure(); const t = c ? c.currentTime : 0; n.g.gain.setTargetAtTime(0, t, 0.05); n.sqG.gain.setTargetAtTime(0, t, 0.05); window.setTimeout(() => { try { n.osc.stop(); n.osc2.stop(); n.sq.stop(); n.g.disconnect(); n.sqG.disconnect(); } catch { /* gone */ } }, 300); } catch { /* gone */ }
  }
}
