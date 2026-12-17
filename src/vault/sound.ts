// Vaultstrike sounds (sfx_vault_*.mp3, made by scripts/gen_vault_audio.py): every gun from the Blip Pistol to the Prism
// Beam, reloads, dry clicks and swaps, hit markers, headshot dings and kill confirms; cube bombs (frag, sticky, frost,
// shock, cluster, void); footsteps on blocks, jumps, the jet-boot double jump, landings, slides, jump pads, boost rings,
// crumbling blocks, laser zaps and falls; the Glitch Legion's blasters, sniper charge-ups, lobbed bombs, rusher slashes,
// spider hisses, smasher stomps, patchbot heals, portal spawns and bots bursting into voxels; the vault bosses' horns,
// roars, slams, beams, missiles, rings, charges, novas, meteor rain and summons; coins, gems, hearts, crates, powers and
// stolen guns; checkpoints, wave horns, opening gates, core alarms and the stage fanfare — each placed left or right by
// where it happens. The wind, the jetpack and the minigun spin are live synths.
import { audio, type Sound } from "@/lib/audio";

export const VAULT_SFX = [
  "tap", "open", "buy", "equip", "upgrade", "start",
  "blip", "pulse", "scatter", "bolt", "brick", "nova", "rail", "ember", "volt", "cube", "prism", "gloop", "reload", "empty", "swap", "hit", "head", "kill", "clank", "crit",
  "throw", "boom", "boom_big", "frost", "shock", "void", "sticky",
  "step", "jump", "double", "land", "slide", "pad", "ring", "crumble", "zap", "fall", "hurt", "heal", "die", "respawn", "shield", "dash",
  "e_bolt", "e_charge", "e_laser", "e_lob", "e_slash", "hiss", "stomp", "patch", "spawn", "pop",
  "boss", "roar", "boss_hit", "boss_down", "slam", "sweep", "missile", "ringblast", "charge", "nova_charge", "nova_blast", "meteor", "summon", "enrage",
  "coin", "coins", "gem", "heart", "ammo", "medkit", "power", "gun", "crate",
  "check", "sector", "wave", "gate", "stage_clear", "core_hit", "alarm", "warn", "slowmo", "combo", "world",
] as const;
export type VaultSfx = (typeof VAULT_SFX)[number];
export const sfxName = (k: string): Sound => `a:vault_${k}` as Sound;
export const VAULT_SOUNDS: Sound[] = VAULT_SFX.map(sfxName);
export const UI_SOUNDS: Sound[] = (["tap", "open", "buy", "equip", "upgrade", "start", "coin"] as const).map(sfxName);

const GAIN: Partial<Record<VaultSfx, number>> = {
  tap: 0.45, coin: 0.22, coins: 0.38, gem: 0.5, step: 0.14, jump: 0.32, double: 0.4, land: 0.3, slide: 0.38,
  blip: 0.42, pulse: 0.24, scatter: 0.55, bolt: 0.34, brick: 0.2, nova: 0.8, rail: 0.7, ember: 0.26, volt: 0.36, cube: 0.6, prism: 0.22, gloop: 0.45,
  hit: 0.34, head: 0.5, kill: 0.5, clank: 0.4, crit: 0.5, reload: 0.5, empty: 0.4, swap: 0.4,
  boom: 0.85, boom_big: 1, e_bolt: 0.32, e_laser: 0.6, e_charge: 0.4, pop: 0.6, spawn: 0.45, hiss: 0.4, stomp: 0.7,
  boss: 0.95, roar: 0.95, boss_down: 1, slam: 0.85, nova_blast: 0.95, stage_clear: 0.95, world: 0.9, wave: 0.7, alarm: 0.55, warn: 0.5,
};
let lastAt: Record<string, number> = {};
/** play a sound, at most every `gap` seconds (so a minigun doesn't stack a dozen sounds a second) */
export function sfx(k: VaultSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number; gap?: number } = {}) {
  const now = performance.now() / 1000, gap = o.gap ?? 0.03;
  if (now - (lastAt[k] ?? -9) < gap) return;
  lastAt[k] = now;
  const big = k === "boom_big" || k === "stage_clear" || k === "boss" || k === "boss_down" || k === "roar" || k === "boom" || k === "nova_blast" || k === "world" || k === "slam" || k === "nova" || k === "rail";
  audio.play(sfxName(k), { gain: (GAIN[k] ?? 0.65) * (o.gain ?? 1), pan: Math.max(-1, Math.min(1, o.pan ?? 0)), rate: o.rate, delay: o.delay, reverb: big ? 0.3 : 0.1, duck: k === "stage_clear" || k === "boss_down" || k === "world" || k === "boss" });
}
export function resetSfx() { lastAt = {}; }

/** live sounds: wind rising with speed and height, the jetpack's roar, the minigun's spin-up whine */
export class LiveSound {
  private n: { src: AudioBufferSourceNode; wind: BiquadFilterNode; windG: GainNode; jet: BiquadFilterNode; jetG: GainNode; osc: OscillatorNode; oscG: GainNode } | null = null;
  update(on: boolean, speed: number, fallSpeed: number, jet: boolean, spin: number) {
    const c = audio.ensure(), out = audio.sfxOut;
    if (!on || !c || !out || audio.isMuted) { this.off(); return; }
    if (!this.n) {
      try {
        const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const src = c.createBufferSource(); src.buffer = nb; src.loop = true;
        const wind = c.createBiquadFilter(); wind.type = "bandpass"; wind.frequency.value = 600; wind.Q.value = 0.7;
        const windG = c.createGain(); windG.gain.value = 0;
        const jetF = c.createBiquadFilter(); jetF.type = "lowpass"; jetF.frequency.value = 900; const jetG = c.createGain(); jetG.gain.value = 0;
        src.connect(wind); wind.connect(windG); windG.connect(out); src.connect(jetF); jetF.connect(jetG); jetG.connect(out);
        const osc = c.createOscillator(); osc.type = "sawtooth"; osc.frequency.value = 120; const oscG = c.createGain(); oscG.gain.value = 0;
        const of = c.createBiquadFilter(); of.type = "lowpass"; of.frequency.value = 1400; osc.connect(of); of.connect(oscG); oscG.connect(out);
        src.start(); osc.start();
        this.n = { src, wind, windG, jet: jetF, jetG, osc, oscG };
      } catch { return; }
    }
    const n = this.n, now = c.currentTime, s = Math.min(1.5, speed / 12 + Math.max(0, -fallSpeed) / 25);
    n.windG.gain.setTargetAtTime(0.006 + s * 0.03, now, 0.2);
    n.wind.frequency.setTargetAtTime(400 + s * 900, now, 0.3);
    n.jetG.gain.setTargetAtTime(jet ? 0.1 : 0, now, 0.08);
    n.oscG.gain.setTargetAtTime(spin > 0.05 ? 0.025 * spin : 0, now, 0.05);
    n.osc.frequency.setTargetAtTime(90 + spin * 260, now, 0.08);
  }
  off() {
    if (!this.n) return; const n = this.n; this.n = null;
    try { const c = audio.ensure(); const t = c ? c.currentTime : 0; n.windG.gain.setTargetAtTime(0, t, 0.05); n.jetG.gain.setTargetAtTime(0, t, 0.05); n.oscG.gain.setTargetAtTime(0, t, 0.05); window.setTimeout(() => { try { n.src.stop(); n.osc.stop(); n.windG.disconnect(); n.jetG.disconnect(); n.oscG.disconnect(); } catch { /* gone */ } }, 300); } catch { /* gone */ }
  }
}
