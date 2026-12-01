// Jetstorm Squadron's music: a war score played live through the site's sound engine (no music files) — driving low
// strings, brass chords and stabs, a horn melody, taiko and timpani, snare rolls, cymbal swells, a choir and synth
// pulses. Each theater has its mood (epic, driving, dark, heroic, tense, bright); every operation and every phase gets
// its own seeded theme, chords and key; boss fights play hotter and heavier; the hangar gets a calm version.
import { audio } from "@/lib/audio";
import { isPhone } from "@/lib/perf";
import type { Theater } from "./theaters";

type Mood = Theater["band"]["mood"];
export interface Tune { mood: Mood; bpm: number; root: number; seed: number; heat: 0 | 1 | 2 }
const MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10];
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
function rng(seed: number) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return (s >>> 8) / 16777216; }; }
const PROGS_MIN = [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 6], [0, 5, 3, 4]];
const PROGS_MAJ = [[0, 4, 5, 3], [0, 3, 4, 4], [5, 3, 0, 4], [0, 5, 3, 4]];

export class JetMusic {
  private ctx: AudioContext | null = null; private out: GainNode | null = null; private rev: GainNode | null = null;
  private timer = 0; private next = 0; private step = 0; private spb = 0.45;
  private tune: Tune | null = null; private key = ""; private minor = true;
  private prog: number[] = []; private prog2: number[] = []; private theme: (number | null)[] = []; private theme2: (number | null)[] = [];
  private noise: AudioBuffer | null = null;
  playing = false;

  hangar() { this.play({ mood: "heroic", bpm: 92, root: 50, seed: 777, heat: 0 }); }
  play(t: Tune) {
    const key = `${t.mood}-${t.seed}-${t.heat}`;
    if (key === this.key && this.playing) return;
    this.stop(0.5);
    this.key = key; this.tune = t;
    this.minor = t.mood !== "bright" && t.mood !== "heroic";
    const R = rng(t.seed * 13 + 5);
    const P = this.minor ? PROGS_MIN : PROGS_MAJ;
    this.prog = P[Math.floor(R() * P.length)]; this.prog2 = P[Math.floor(R() * P.length)];
    this.spb = 60 / (t.bpm * (t.heat === 2 ? 1.05 : t.heat === 0 ? 0.85 : 1));
    // two themes of 8 eighth-notes per bar over 2 bars, as scale steps above the chord root (null = hold)
    const mk = () => { const m: (number | null)[] = []; for (let i = 0; i < 16; i++) { const strong = i % 4 === 0; m.push(R() < (strong ? 0.85 : i % 2 === 0 ? 0.45 : 0.18) ? (strong ? [0, 2, 4, 7][Math.floor(R() * 4)] : [1, 2, 3, 4, 5, 6][Math.floor(R() * 6)]) : null); } m[0] = 4; return m; };
    this.theme = mk(); this.theme2 = mk(); this.theme2[0] = 7;
    this.start();
  }
  private start() {
    const c = audio.ensure(); if (!c) return; this.ctx = c;
    const dest = audio.musicOut; if (!dest) return;
    this.out = c.createGain(); this.out.gain.value = 0.0001; this.out.connect(dest);
    this.out.gain.setTargetAtTime(this.tune?.heat === 0 ? 0.5 : 0.7, c.currentTime + 0.05, 0.4);
    const ro = audio.reverbOut; this.rev = c.createGain(); this.rev.gain.value = isPhone() ? 0 : 0.3; this.out.connect(this.rev); if (ro) this.rev.connect(ro);
    if (!this.noise) { const n = c.createBuffer(1, c.sampleRate, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = n; }
    this.next = c.currentTime + 0.12; this.step = 0; this.playing = true;
    this.timer = window.setInterval(() => this.schedule(), isPhone() ? 50 : 25);
  }
  stop(fade = 0.5) {
    this.playing = false; clearInterval(this.timer);
    const o = this.out, c = this.ctx;
    if (o && c) { o.gain.setTargetAtTime(0.0001, c.currentTime, fade / 3); window.setTimeout(() => { try { o.disconnect(); } catch { /* gone */ } }, fade * 1000 + 300); }
    this.out = null; this.key = "";
  }
  pause() { const t = this.tune; this.stop(0.2); this.tune = t; }
  resume() { if (this.tune && !this.playing) { const t = this.tune; this.key = ""; this.play(t); } }
  dispose() { this.stop(0.2); this.tune = null; }

  private schedule() {
    const c = this.ctx; if (!c || !this.playing || !this.tune) return;
    const ahead = isPhone() ? 0.9 : 0.5;
    while (this.next < c.currentTime + ahead) { this.sixteenth(this.step, this.next); this.step++; this.next += this.spb / 4; }
  }
  private note(deg: number, oct = 0) { const sc = this.minor ? MIN : MAJ; const o = Math.floor(deg / 7); return this.tune!.root + sc[((deg % 7) + 7) % 7] + 12 * (o + oct); }
  private sixteenth(i: number, t: number) {
    const T = this.tune!, mood = T.mood, heat = T.heat;
    const bar = Math.floor(i / 16), s = i % 16, beat = Math.floor(s / 4), sub = s % 4;
    const section = Math.floor(bar / 8) % 4, chorus = section >= 2;
    const ch = (chorus ? this.prog2 : this.prog)[bar % 4];
    const root = this.note(ch, -1), fifth = this.note(ch + 4, -1), third = this.note(ch + 2, -1);
    // driving low strings: 16ths on the root (8ths in the hangar), octave jumps on the beat
    if (heat === 0 ? sub % 2 === 0 : true) this.strings(sub === 0 && beat % 2 === 0 ? root - 12 : root, t, this.spb * 0.22, heat === 0 ? 0.04 : sub === 0 ? 0.07 : 0.05);
    // brass: chord swells on the bar, stabs on the off-beats when it's hot
    if (s === 0) this.brass([root, third, fifth].map((m) => m + 12), t, this.spb * 3.6, heat === 0 ? 0.025 : 0.04);
    if (heat >= 1 && (mood === "heroic" || mood === "epic" || heat === 2) && (s === 6 || s === 14) && bar % 2 === 1) this.brass([root, fifth].map((m) => m + 12), t, this.spb * 0.35, 0.05);
    // choir pad for epic and dark moods
    if ((mood === "epic" || mood === "dark") && s === 0 && bar % 2 === 0) this.choir([root + 12, third + 12, fifth + 12], t, this.spb * 8, heat === 0 ? 0.02 : 0.03);
    // synth pulse for driving and tense moods
    if ((mood === "drive" || mood === "tense" || heat === 2) && sub % 2 === 0) this.pulse([root + 24, fifth + 12, third + 24, fifth + 24][(s / 2) % 4], t, 0.03);
    // the horn theme (from the first phase on), the chorus theme an octave up
    if (heat >= 1 && sub % 2 === 0) {
      const th = chorus ? this.theme2 : this.theme, k = ((bar % 2) * 8 + s / 2) % 16, d = th[k];
      if (d !== null) this.horn(this.note(ch + d, chorus ? 1 : 0) + 12, t, this.spb * (th[(k + 1) % 16] === null ? 0.95 : 0.48), chorus ? 0.07 : 0.06);
    }
    // percussion
    const hot = heat === 2;
    if (heat === 0) { if (s === 0) this.taiko(t, 0.35); return; }
    if (sub === 0 && (beat === 0 || beat === 2 || (hot && beat === 3))) this.taiko(t, 0.7);
    if (sub === 0 && (beat === 1 || beat === 3)) this.snare(t, mood === "heroic" ? 0.45 : 0.32);
    if (mood === "heroic" && sub === 2) this.snare(t, 0.12);
    if ((hot || mood === "drive") && sub % 2 === 1) this.hat(t, 0.06);
    if (s === 0 && bar % 4 === 0) this.cymbal(t, 0.12);
    if (bar % 8 === 7 && beat === 3) this.snare(t + (sub * this.spb) / 4, 0.22);
    if (s === 0 && bar % 2 === 1) this.timpani(root - 12, t, 0.3);
  }

  // ---------------------------------------------------------------- voices
  private env(g: GainNode, t: number, a: number, peak: number, dur: number, rel = 0.1) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + Math.max(a, dur)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel); }
  private strings(m: number, t: number, dur: number, vol: number) {
    const c = this.ctx!, g = c.createGain(), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 900; lp.Q.value = 1.2;
    for (const det of [-7, 7]) { const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = mtof(m); o.detune.value = det; o.connect(lp); o.start(t); o.stop(t + dur + 0.1); }
    lp.connect(g); g.connect(this.out!); this.env(g, t, 0.008, vol, dur, 0.06);
  }
  private brass(ms: number[], t: number, dur: number, vol: number) {
    const c = this.ctx!, g = c.createGain(), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(500, t); lp.frequency.linearRampToValueAtTime(2200, t + Math.min(0.25, dur * 0.3)); lp.frequency.exponentialRampToValueAtTime(900, t + dur);
    for (const m of ms) for (const det of [-5, 5]) { const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = mtof(m); o.detune.value = det; o.connect(lp); o.start(t); o.stop(t + dur + 0.2); }
    lp.connect(g); g.connect(this.out!); this.env(g, t, Math.min(0.12, dur * 0.2), vol, dur, 0.18);
  }
  private horn(m: number, t: number, dur: number, vol: number) {
    const c = this.ctx!, g = c.createGain(), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1500;
    const o = c.createOscillator(), o2 = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain();
    o.type = "sawtooth"; o2.type = "triangle"; o.frequency.value = mtof(m); o2.frequency.value = mtof(m) * 0.5;
    lfo.frequency.value = 5; lg.gain.value = mtof(m) * 0.006; lfo.connect(lg); lg.connect(o.frequency);
    o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(this.out!);
    this.env(g, t, 0.06, vol, dur, 0.15);
    for (const x of [o, o2, lfo]) { x.start(t); x.stop(t + dur + 0.2); }
  }
  private choir(ms: number[], t: number, dur: number, vol: number) {
    const c = this.ctx!, g = c.createGain(), bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 850; bp.Q.value = 0.7;
    for (const m of ms) for (const det of [-9, 0, 9]) { const o = c.createOscillator(); o.type = "triangle"; o.frequency.value = mtof(m); o.detune.value = det; o.connect(bp); o.start(t); o.stop(t + dur + 0.6); }
    bp.connect(g); g.connect(this.out!); this.env(g, t, dur * 0.3, vol, dur, 0.5);
  }
  private pulse(m: number, t: number, vol: number) {
    const c = this.ctx!, g = c.createGain(), o = c.createOscillator(), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2600;
    o.type = "square"; o.frequency.value = mtof(m); o.connect(lp); lp.connect(g); g.connect(this.out!);
    this.env(g, t, 0.004, vol, this.spb * 0.18, 0.05); o.start(t); o.stop(t + this.spb * 0.3);
  }
  private noiseHit(t: number, vol: number, type: BiquadFilterType, f: number, q: number, dur: number) {
    const c = this.ctx!, s = c.createBufferSource(); s.buffer = this.noise;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = c.createGain(); s.connect(fl); fl.connect(g); g.connect(this.out!);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  private taiko(t: number, v: number) { const c = this.ctx!, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.25); o.connect(g); g.connect(this.out!); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * 0.5, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45); o.start(t); o.stop(t + 0.5); this.noiseHit(t, v * 0.08, "lowpass", 600, 0.7, 0.12); }
  private snare(t: number, v: number) { this.noiseHit(t, v * 0.25, "bandpass", 1800, 0.6, 0.16); }
  private hat(t: number, v: number) { this.noiseHit(t, v, "highpass", 7000, 0.8, 0.05); }
  private cymbal(t: number, v: number) { this.noiseHit(t, v, "highpass", 5000, 0.5, 1.6); }
  private timpani(m: number, t: number, v: number) { const c = this.ctx!, o = c.createOscillator(), g = c.createGain(); o.frequency.value = mtof(m); o.connect(g); g.connect(this.out!); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * 0.35, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0); o.start(t); o.stop(t + 1.1); }
}
