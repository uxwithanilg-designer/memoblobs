// Sunfang Run sounds (sfx_fang_*.mp3, made by scripts/gen_fang_audio.py): footsteps on stone, jumps, landings, slides,
// lane swishes and corner turns, stumbles and falls, splashes, whooshes, mine-cart rails, the zip-line whirr, wing flaps,
// creaking rope bridges and crumbling floors; blades, saws, fire jets, slamming gates, rolling boulders and darts; every
// wrist gun, hits, shattering stone, squawks, bombs (clay, fire, frost, thunder, cluster, smoke), throws and crates;
// powers; coins, gems, hearts and rings; the Sunfang's roar, stomps, growl and the heartbeat when it's close; boss
// horns, hits, beams, slams, falling rocks, lightning, waves, summons and screeches; shrine chimes, stage fanfares, the
// "caught" sting, near misses and combos — each placed left or right by where it happens. The wind of the run, the
// rattle of the rails, the rush of the river and the whirr of the cable are live synths that follow the runner.
import { audio, type Sound } from "@/lib/audio";

export const FANG_SFX = [
  "tap", "open", "buy", "equip", "upgrade", "start",
  "step", "jump", "land", "slide", "swish", "turn", "stumble", "fall", "splash", "whoosh", "rail", "zip", "flap", "creak", "crumble",
  "blade", "saw", "fire", "gate", "boulder", "dart",
  "spark", "twin", "scatter", "rifle", "arc", "rocket", "flame", "minigun", "hit", "shatter", "squawk", "boom", "boom_big", "frost", "thunder", "cluster", "smoke", "throw", "crate",
  "power", "magnet", "shield", "shield_hit", "boost", "wings", "double", "slowmo",
  "coin", "coins", "gem", "heart", "ring",
  "roar", "stomp", "growl", "heartbeat",
  "boss", "boss_hit", "boss_down", "beam", "slam", "rocks", "bolt", "wave", "summon", "screech",
  "leg", "shrine", "stage_clear", "ouch", "heart_lost", "caught", "revive", "tick", "bonus", "near", "combo", "world",
] as const;
export type FangSfx = (typeof FANG_SFX)[number];
export const sfxName = (k: string): Sound => `a:fang_${k}` as Sound;
export const FANG_SOUNDS: Sound[] = FANG_SFX.map(sfxName);
export const UI_SOUNDS: Sound[] = (["tap", "open", "buy", "equip", "upgrade", "start", "coin"] as const).map(sfxName);

const GAIN: Partial<Record<FangSfx, number>> = {
  tap: 0.45, coin: 0.24, coins: 0.4, gem: 0.5, tick: 0.35, step: 0.16, swish: 0.3, turn: 0.4, land: 0.35, jump: 0.38, slide: 0.42,
  spark: 0.26, twin: 0.26, minigun: 0.2, scatter: 0.42, rifle: 0.42, arc: 0.4, rocket: 0.45, flame: 0.3, hit: 0.32, shatter: 0.55, squawk: 0.4,
  boom: 0.85, boom_big: 1, thunder: 0.8, rail: 0.35, creak: 0.35, crumble: 0.5, saw: 0.4, blade: 0.45, fire: 0.45, gate: 0.5, dart: 0.4,
  roar: 0.95, stomp: 0.7, growl: 0.6, heartbeat: 0.55, boss: 0.9, boss_down: 1, beam: 0.6, slam: 0.85, rocks: 0.6, bolt: 0.8,
  leg: 0.7, shrine: 0.75, stage_clear: 0.95, bonus: 0.5, near: 0.55, combo: 0.5, world: 0.9, ring: 0.5,
};
let lastAt: Record<string, number> = {};
/** play a sound; the same sound at most every `gap` seconds (so a minigun doesn't stack a dozen sounds a second) */
export function sfx(k: FangSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number; gap?: number } = {}) {
  const now = performance.now() / 1000, gap = o.gap ?? 0.03;
  if (now - (lastAt[k] ?? -9) < gap) return;
  lastAt[k] = now;
  const big = k === "boom_big" || k === "stage_clear" || k === "boss" || k === "boss_down" || k === "roar" || k === "boom" || k === "thunder" || k === "world" || k === "slam" || k === "caught";
  audio.play(sfxName(k), { gain: (GAIN[k] ?? 0.65) * (o.gain ?? 1), pan: Math.max(-1, Math.min(1, o.pan ?? 0)), rate: o.rate, delay: o.delay, reverb: big ? 0.3 : 0.1, duck: k === "stage_clear" || k === "boss_down" || k === "caught" || k === "world" });
}
export function resetSfx() { lastAt = {}; }

/**
 * the live sound of the run: wind rushing past (filtered noise rising with speed), the rattle and rumble of mine-cart
 * rails, the rush of a river and the whirr of a zip-line pulley. Routed into the sound engine's effects bus.
 */
export type Ride = "run" | "cart" | "river" | "zip" | "glide" | "off";
export class RunSound {
  private n: { src: AudioBufferSourceNode; wind: BiquadFilterNode; windG: GainNode; low: BiquadFilterNode; lowG: GainNode; osc: OscillatorNode; oscG: GainNode } | null = null;
  update(on: boolean, speed: number, ride: Ride, t: number) {
    const c = audio.ensure(), out = audio.sfxOut;
    if (!on || !c || !out || audio.isMuted || ride === "off") { this.off(); return; }
    if (!this.n) {
      try {
        const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const src = c.createBufferSource(); src.buffer = nb; src.loop = true;
        const wind = c.createBiquadFilter(); wind.type = "bandpass"; wind.frequency.value = 700; wind.Q.value = 0.6;
        const windG = c.createGain(); windG.gain.value = 0;
        const low = c.createBiquadFilter(); low.type = "lowpass"; low.frequency.value = 300; low.Q.value = 1;
        const lowG = c.createGain(); lowG.gain.value = 0;
        src.connect(wind); wind.connect(windG); windG.connect(out); src.connect(low); low.connect(lowG); lowG.connect(out);
        const osc = c.createOscillator(); osc.type = "triangle"; osc.frequency.value = 220; const oscG = c.createGain(); oscG.gain.value = 0; osc.connect(oscG); oscG.connect(out);
        src.start(); osc.start();
        this.n = { src, wind, windG, low, lowG, osc, oscG };
      } catch { return; }
    }
    const n = this.n, now = c.currentTime, s = Math.min(1.3, speed / 22);
    const windV = ride === "glide" ? 0.11 : ride === "zip" ? 0.07 : 0.018 + s * 0.035;
    n.windG.gain.setTargetAtTime(windV, now, 0.2);
    n.wind.frequency.setTargetAtTime(ride === "glide" ? 900 + Math.sin(t * 0.7) * 300 : 500 + s * 700, now, 0.3);
    // rails: a low rumble with a clack on every tie; the river: a broad low roar
    const lowV = ride === "cart" ? 0.16 + Math.max(0, Math.sin(t * speed * 1.1)) * 0.06 : ride === "river" ? 0.14 : 0;
    n.lowG.gain.setTargetAtTime(lowV, now, 0.08);
    n.low.frequency.setTargetAtTime(ride === "river" ? 900 : 260, now, 0.2);
    n.oscG.gain.setTargetAtTime(ride === "zip" ? 0.02 : 0, now, 0.1);
    n.osc.frequency.setTargetAtTime(180 + speed * 14, now, 0.2);
  }
  off() {
    if (!this.n) return; const n = this.n; this.n = null;
    try { const c = audio.ensure(); const t = c ? c.currentTime : 0; n.windG.gain.setTargetAtTime(0, t, 0.05); n.lowG.gain.setTargetAtTime(0, t, 0.05); n.oscG.gain.setTargetAtTime(0, t, 0.05); window.setTimeout(() => { try { n.src.stop(); n.osc.stop(); n.windG.disconnect(); n.lowG.disconnect(); n.oscG.disconnect(); } catch { /* gone */ } }, 300); } catch { /* gone */ }
  }
}
