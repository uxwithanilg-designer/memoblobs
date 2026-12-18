// Thunderback sounds (sfx_thunder_*.mp3, made by scripts/gen_thunder_audio.py): the silverback's heavy footfalls, leaps,
// ground-shaking landings, punches whooshing into concrete, the two-fisted slam, the chest-beating roar, grabs and
// throws, hurts and knock-downs; buildings cracking, glass bursting, floors crumbling and whole towers collapsing, cars
// crunched, flung and blown up; the storm gauntlets (bolts, knuckle rockets, banana lobs, arc chains, the laser, the
// volt gatling, the thunder nova) and the bombs; the robot army's rifles, rockets, tank cannons, artillery whistles,
// jets screaming past, drones, mech stomps, robots bursting into sparks, roof turrets, alarms and wave horns; the
// titans' horns, mech roars, hits, missiles, laser charges and beams, stomps, charges and summons, and the titan going
// down; coins, gems, hearts, bananas, storm cells, crates and powers; checkpoints, sector clears, gates, the crown
// fanfare, the stage fanfare and the new-city swell — each placed left or right by where it happens. The city's hum,
// the wind, the laser's whine and nearby gunship rotors are live synths.
import { audio, type Sound } from "@/lib/audio";

export const THUNDER_SFX = [
  "tap", "open", "buy", "equip", "upgrade", "start",
  "step", "jump", "double", "land", "punch", "punch_hit", "slam", "roar", "beat", "grab", "throw", "hurt", "die", "respawn", "climb",
  "crack", "crumble", "collapse", "collapse_big", "glass", "car_crush", "car_hit", "car_boom", "debris",
  "bolt", "rocket", "lob", "chain", "beam", "gatling", "nova", "zap", "dry",
  "boom", "boom_big", "frost", "storm_keg", "sticky", "vortex", "cluster",
  "e_gun", "e_rocket", "e_cannon", "e_shell", "e_jet", "e_drone", "e_mech", "robot_die", "turret", "alarm", "horn",
  "boss", "boss_roar", "boss_hit", "boss_down", "missile", "laser_charge", "laser", "stomp", "charge", "summon", "warn", "shield_hit",
  "coin", "coins", "gem", "heart", "banana", "power", "cell", "crate",
  "check", "sector", "gate", "crown", "stage_clear", "world", "combo", "slowmo", "rage",
] as const;
export type ThunderSfx = (typeof THUNDER_SFX)[number];
export const sfxName = (k: string): Sound => `a:thunder_${k}` as Sound;
export const THUNDER_SOUNDS: Sound[] = THUNDER_SFX.map(sfxName);
export const UI_SOUNDS: Sound[] = (["tap", "open", "buy", "equip", "upgrade", "start", "coin"] as const).map(sfxName);

const GAIN: Partial<Record<ThunderSfx, number>> = {
  tap: 0.45, coin: 0.2, coins: 0.38, gem: 0.5, step: 0.42, jump: 0.45, land: 0.7, punch: 0.45, punch_hit: 0.6, slam: 0.95, roar: 1, beat: 0.8,
  crack: 0.55, crumble: 0.7, collapse: 0.9, collapse_big: 1, glass: 0.5, car_crush: 0.55, car_hit: 0.5, car_boom: 0.8, debris: 0.4,
  bolt: 0.36, rocket: 0.5, lob: 0.4, chain: 0.45, beam: 0.3, gatling: 0.22, nova: 0.75, zap: 0.4,
  boom: 0.85, boom_big: 1, e_gun: 0.22, e_rocket: 0.38, e_cannon: 0.6, e_shell: 0.45, e_jet: 0.7, e_drone: 0.3, e_mech: 0.55, robot_die: 0.45, turret: 0.3,
  boss: 0.95, boss_roar: 0.95, boss_down: 1, stage_clear: 0.95, world: 0.9, horn: 0.7, alarm: 0.5, warn: 0.5, crown: 0.95,
};
let lastAt: Record<string, number> = {};
/** play a sound, at most every `gap` seconds */
export function sfx(k: ThunderSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number; gap?: number } = {}) {
  const now = performance.now() / 1000, gap = o.gap ?? 0.03;
  if (now - (lastAt[k] ?? -9) < gap) return;
  lastAt[k] = now;
  const big = k === "boom_big" || k === "stage_clear" || k === "boss" || k === "boss_down" || k === "roar" || k === "boom" || k === "collapse" || k === "collapse_big" || k === "world" || k === "slam" || k === "nova" || k === "crown" || k === "boss_roar";
  audio.play(sfxName(k), { gain: (GAIN[k] ?? 0.65) * (o.gain ?? 1), pan: Math.max(-1, Math.min(1, o.pan ?? 0)), rate: o.rate, delay: o.delay, reverb: big ? 0.32 : 0.12, duck: k === "stage_clear" || k === "boss_down" || k === "world" || k === "boss" || k === "collapse_big" || k === "crown" });
}
export function resetSfx() { lastAt = {}; }

/** live sounds: the city's hum and wind, the laser-eyes whine, the thrum of nearby gunships */
export class LiveSound {
  private n: { src: AudioBufferSourceNode; wind: BiquadFilterNode; windG: GainNode; rot: BiquadFilterNode; rotG: GainNode; lfo: OscillatorNode; lfoG: GainNode; osc: OscillatorNode; oscG: GainNode } | null = null;
  update(on: boolean, speed: number, beam: boolean, rotor: number) {
    const c = audio.ensure(), out = audio.sfxOut;
    if (!on || !c || !out || audio.isMuted) { this.off(); return; }
    if (!this.n) {
      try {
        const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const src = c.createBufferSource(); src.buffer = nb; src.loop = true;
        const wind = c.createBiquadFilter(); wind.type = "bandpass"; wind.frequency.value = 500; wind.Q.value = 0.6;
        const windG = c.createGain(); windG.gain.value = 0;
        const rot = c.createBiquadFilter(); rot.type = "lowpass"; rot.frequency.value = 260; const rotG = c.createGain(); rotG.gain.value = 0;
        // the rotor's chop: an LFO on the rotor noise's gain
        const lfo = c.createOscillator(); lfo.frequency.value = 11; const lfoG = c.createGain(); lfoG.gain.value = 0; lfo.connect(lfoG); lfoG.connect(rotG.gain);
        src.connect(wind); wind.connect(windG); windG.connect(out); src.connect(rot); rot.connect(rotG); rotG.connect(out);
        const osc = c.createOscillator(); osc.type = "sawtooth"; osc.frequency.value = 220; const oscG = c.createGain(); oscG.gain.value = 0;
        const of = c.createBiquadFilter(); of.type = "bandpass"; of.frequency.value = 1800; of.Q.value = 2; osc.connect(of); of.connect(oscG); oscG.connect(out);
        src.start(); osc.start(); lfo.start();
        this.n = { src, wind, windG, rot, rotG, lfo, lfoG, osc, oscG };
      } catch { return; }
    }
    const n = this.n, now = c.currentTime, s = Math.min(1.2, speed / 16);
    n.windG.gain.setTargetAtTime(0.012 + s * 0.02, now, 0.3);
    n.wind.frequency.setTargetAtTime(380 + s * 500, now, 0.3);
    const r = Math.min(1, rotor);
    n.rotG.gain.setTargetAtTime(r * 0.06, now, 0.2); n.lfoG.gain.setTargetAtTime(r * 0.05, now, 0.2);
    n.oscG.gain.setTargetAtTime(beam ? 0.035 : 0, now, 0.04);
    n.osc.frequency.setTargetAtTime(beam ? 240 + Math.sin(now * 30) * 20 : 200, now, 0.05);
  }
  off() {
    if (!this.n) return; const n = this.n; this.n = null;
    try {
      const c = audio.ensure(); const t = c ? c.currentTime : 0;
      n.windG.gain.setTargetAtTime(0, t, 0.05); n.rotG.gain.setTargetAtTime(0, t, 0.05); n.oscG.gain.setTargetAtTime(0, t, 0.05);
      window.setTimeout(() => { try { n.src.stop(); n.osc.stop(); n.lfo.stop(); n.windG.disconnect(); n.rotG.disconnect(); n.oscG.disconnect(); } catch { /* gone */ } }, 300);
    } catch { /* closed */ }
  }
}
