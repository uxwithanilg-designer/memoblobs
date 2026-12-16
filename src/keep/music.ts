// Ashkeep — the soundtrack, composed live with Web Audio (no music files). Under everything the dungeon's own sound:
// a low drone on an open fifth that breathes like air moving through the stone; over it a slow pad of old modal
// chords and each depth's own instrument playing a sparse, seeded tune with a long cathedral reverb — a hurdy-gurdy in
// the gaol, a lute in the warrens, low strings in the armoury, a harp over the cisterns, an organ in the crypts and
// the chapel, a choir, a wooden flute, a hammered dulcimer, bells — and every stage seeds a new tune, chords and
// tempo, so the same night never plays twice. The music follows the danger: still while you explore, a trembling
// high cluster when something hunts nearby, and in a chase a driving low ostinato, war drums and braams. The Warden
// stages get choir, organ and drums. The escape resolves to a warm open chord.
import { audio } from "@/lib/audio";
import { isPhone } from "@/lib/perf";
import { Rng } from "./core";
import type { Band, Mode } from "./worlds";

const SCALE: Record<Mode, number[]> = {
  min: [0, 2, 3, 5, 7, 8, 10], phr: [0, 1, 3, 5, 7, 8, 10], loc: [0, 1, 3, 5, 6, 8, 10], dim: [0, 2, 3, 5, 6, 8, 9, 11],
  whole: [0, 2, 4, 6, 8, 10], hmin: [0, 2, 3, 5, 7, 8, 11], dor: [0, 2, 3, 5, 7, 9, 10],
};
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const PROGS = [[0, 5, 3, 4], [0, 3, 5, 6], [0, 6, 5, 4], [0, 1, 0, 5], [0, 5, 6, 3], [0, 2, 5, 4]];

export interface SongSpec { seed: number; band: Band; root: number; mode: Mode; bpm: number; mood: "title" | "explore" | "boss" }
interface Song { spec: SongSpec; scale: number[]; root: number; spb: number; prog: number[]; motif: (number | null)[]; motif2: (number | null)[]; bars: number; oct: number }

export class AkMusic {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private dry: GainNode | null = null; private wet: GainNode | null = null;
  private bus: { lead: GainNode; pad: GainNode; drone: GainNode; tense: GainNode; chase: GainNode; drums: GainNode } | null = null;
  private noise: AudioBuffer | null = null;
  private droneOsc: OscillatorNode[] = []; private droneLp: BiquadFilterNode | null = null;
  private song: Song | null = null;
  private t0 = 0; private step = 0; private timer = 0;
  private vol = 1.05;
  private energy = 0.3; private energyTo = 0.3;
  private paused = false;

  private ensure(): boolean {
    if (this.ctx && this.out) return true;
    const c = audio.ensure();
    const dest = audio.musicOut;
    if (!c || !dest) return false;
    this.ctx = c;
    this.out = c.createGain(); this.out.gain.value = 0.0001; this.out.connect(dest);
    // a long, dark hall: a generated impulse response
    const rev = c.createConvolver();
    const len = Math.floor(c.sampleRate * (isPhone() ? 2.6 : 3.6)), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6) * (i < 200 ? i / 200 : 1); }
    rev.buffer = ir;
    const revLp = c.createBiquadFilter(); revLp.type = "lowpass"; revLp.frequency.value = 3200;
    this.wet = c.createGain(); this.wet.gain.value = 0.55;
    this.dry = c.createGain(); this.dry.gain.value = 1;
    rev.connect(revLp); revLp.connect(this.wet); this.wet.connect(this.out); this.dry.connect(this.out);
    const mk = (g: number, pan: number, send: number) => {
      const n = c.createGain(); n.gain.value = g;
      const p = c.createStereoPanner(); p.pan.value = pan; n.connect(p); p.connect(this.dry!);
      const s = c.createGain(); s.gain.value = send; p.connect(s); s.connect(rev);
      return n;
    };
    this.bus = { lead: mk(0.3, 0.12, 0.9), pad: mk(0.16, -0.1, 0.7), drone: mk(0.28, 0, 0.3), tense: mk(0.0, 0.2, 0.8), chase: mk(0.0, 0, 0.25), drums: mk(0.0, 0, 0.35) };
    const nl = c.sampleRate;
    this.noise = c.createBuffer(1, nl, c.sampleRate);
    const nd = this.noise.getChannelData(0);
    for (let i = 0; i < nl; i++) nd[i] = Math.random() * 2 - 1;
    return true;
  }

  play(spec: SongSpec) {
    if (!this.ensure()) return;
    const c = this.ctx!;
    this.song = compose(spec);
    if (this.timer) window.clearInterval(this.timer);
    const now = c.currentTime;
    this.out!.gain.cancelScheduledValues(now);
    this.out!.gain.setValueAtTime(Math.max(0.0001, this.out!.gain.value), now);
    this.out!.gain.linearRampToValueAtTime(0.0001, now + 0.4);
    this.out!.gain.linearRampToValueAtTime(this.paused ? 0.0001 : this.vol, now + 2.2);
    this.startDrone(now + 0.4);
    this.t0 = now + 0.45; this.step = 0;
    this.timer = window.setInterval(() => this.schedule(), isPhone() ? 60 : 30);
    this.schedule();
  }
  /** 0.2 calm .. 0.55 something is near .. 0.85+ it is chasing you */
  intensity(k: number) { this.energyTo = Math.max(0, Math.min(1, k)); }
  duck(sec: number) {
    if (!this.ctx || !this.out || this.paused) return;
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(Math.max(0.0001, this.out.gain.value), now);
    this.out.gain.linearRampToValueAtTime(0.12, now + 0.08);
    this.out.gain.linearRampToValueAtTime(this.vol, now + sec);
  }
  pause(on: boolean) {
    if (on === this.paused) return;
    this.paused = on;
    if (!this.ctx || !this.out) return;
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setTargetAtTime(on ? 0.0001 : this.vol, now, 0.1);
    if (!on && this.song) { this.t0 = now + 0.1; this.step = 0; }
  }
  /** a warm chord that resolves everything (dawn, the escape) */
  resolve() {
    if (!this.ctx || !this.song || !this.bus) return;
    const c = this.ctx, s = this.song, t = c.currentTime + 0.05;
    for (const iv of [0, 7, 12, 16, 19]) this.pad(mtof(s.root + 12 + iv), t, 3.5, 0.5, "sine");
  }

  private startDrone(t: number) {
    const c = this.ctx!, s = this.song!;
    for (const o of this.droneOsc) try { o.stop(t); } catch { /* stopped */ }
    this.droneOsc = [];
    const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 260; lp.Q.value = 4;
    const g = c.createGain(); g.gain.value = 0; g.gain.linearRampToValueAtTime(0.9, t + 3);
    lp.connect(g); g.connect(this.bus!.drone);
    const f = mtof(s.root - 12);
    for (const [type, mul, det] of [["sawtooth", 1, -6], ["sawtooth", 1, 7], ["sine", 0.5, 0], ["triangle", 1.5, 3]] as [OscillatorType, number, number][]) {
      const o = c.createOscillator(); o.type = type; o.frequency.value = f * mul; o.detune.value = det;
      const og = c.createGain(); og.gain.value = type === "sine" ? 0.6 : 0.22;
      o.connect(og); og.connect(lp); o.start(t);
      this.droneOsc.push(o);
    }
    // the fifth above, soft, and wind through the stone: filtered noise that swells and falls
    {
      const o = c.createOscillator(); o.type = "sine"; o.frequency.value = f * 1.5; const og = c.createGain(); og.gain.value = 0.16; o.connect(og); og.connect(lp); o.start(t); this.droneOsc.push(o);
      const n = c.createBufferSource(); n.buffer = this.noise; n.loop = true;
      const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 420; bp.Q.value = 0.7;
      const hg = c.createGain(); hg.gain.value = 0; hg.gain.linearRampToValueAtTime(0.06, t + 4);
      n.connect(bp); bp.connect(hg); hg.connect(this.bus!.drone); n.start(t);
      const wob = c.createOscillator(), wg = c.createGain(); wob.frequency.value = 0.07 + Math.random() * 0.05; wg.gain.value = 0.045; wob.connect(wg); wg.connect(hg.gain); wob.start(t);
      const sweep = c.createOscillator(), sg = c.createGain(); sweep.frequency.value = 0.04; sg.gain.value = 220; sweep.connect(sg); sg.connect(bp.frequency); sweep.start(t);
      this.droneOsc.push(wob, sweep, n as unknown as OscillatorNode);
    }
    // the drone breathes: a slow filter sweep
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.05 + Math.random() * 0.04; lg.gain.value = 140;
    lfo.connect(lg); lg.connect(lp.frequency); lfo.start(t); this.droneOsc.push(lfo);
    this.droneLp = lp;
  }

  private schedule() {
    if (!this.ctx || !this.song || this.paused) return;
    const c = this.ctx, s = this.song, b = this.bus!;
    const st = s.spb / 4;
    this.energy += (this.energyTo - this.energy) * 0.08;
    const e = this.energy;
    const now = c.currentTime;
    // the layers fade with the danger
    b.tense.gain.setTargetAtTime(Math.max(0, (e - 0.45) * 0.5), now, 0.4);
    b.chase.gain.setTargetAtTime(e > 0.78 ? 0.42 : 0, now, e > 0.78 ? 0.08 : 0.8);
    b.drums.gain.setTargetAtTime(e > 0.78 || s.spec.mood === "boss" ? 0.5 : 0, now, 0.15);
    b.lead.gain.setTargetAtTime(e > 0.8 ? 0.12 : 0.3, now, 0.5);
    if (this.droneLp) this.droneLp.Q.setTargetAtTime(4 + e * 8, now, 0.5);
    while (this.t0 + this.step * st < now + 0.25) {
      const t = this.t0 + this.step * st;
      this.at(this.step, t, st, e);
      this.step++;
    }
  }
  private at(i: number, t: number, st: number, e: number) {
    const s = this.song!, sp = s.spec, bar = Math.floor(i / 16), pos = i % 16;
    const chordDeg = s.prog[bar % s.prog.length];
    const note = (deg: number, oct = 0) => { const L = s.scale.length; const o = Math.floor(deg / L); return s.root + s.scale[((deg % L) + L) % L] + 12 * (o + oct); };
    // the pad: a new chord every bar, slow
    if (pos === 0) for (const d of [0, 2, 4]) this.pad(mtof(note(chordDeg + d, 0)), t, s.spb * 4.2, 0.18, sp.band === "organ" ? "organ" : sp.band === "choir" ? "choir" : sp.band === "harp" || sp.band === "bells" || sp.band === "dulcimer" || sp.band === "flute" ? "sine" : "saw");
    // the tune: sparse, two phrases, the second answers the first
    const m = (bar % 4 < 2 ? s.motif : s.motif2)[(bar % 2) * 16 + pos];
    if (m !== null && m !== undefined && (sp.mood !== "explore" || e < 0.85)) this.voice(sp.band, mtof(note(chordDeg + m, s.oct)), t, st);
    // something is close: a trembling cluster up high
    if (e > 0.45 && pos % 8 === 0) for (const iv of [0, 1, 6]) this.tremolo(mtof(s.root + 36 + iv + (bar % 2)), t, s.spb * 2, this.bus!.tense);
    // the chase: a driving low ostinato, drums, a braam on the bar
    if (e > 0.78 || sp.mood === "boss") {
      const bpat = "x.xx.x.xx.x.x.xx";
      if (bpat[pos] === "x") this.bass(mtof(note(chordDeg, -2) + (pos === 7 || pos === 15 ? 1 : 0)), t, st * 0.9);
      if (pos === 0 || pos === 6 || pos === 10) this.drum("taiko", t);
      if (pos === 4 || pos === 12) this.drum("hit", t);
      if (pos % 2 === 1) this.drum("tick", t);
      if (pos === 0 && bar % 2 === 0) this.braam(mtof(note(chordDeg, -1)), t, s.spb * 3);
    }
  }

  // ---------------------------------------------------------------- voices
  private env(g: GainNode, t: number, a: number, peak: number, dur: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.02, dur));
  }
  private osc(type: OscillatorType, f: number, t: number, dur: number, to: AudioNode, gain: number, a = 0.005, det = 0) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = f; o.detune.value = det;
    o.connect(g); g.connect(to); this.env(g, t, a, gain, dur);
    o.start(t); o.stop(t + dur + 0.05);
    return o;
  }
  private voice(band: Band, f: number, t: number, st: number) {
    const L = this.bus!.lead;
    switch (band) {
      case "bells": { this.osc("sine", f, t, 3.2, L, 0.26); this.osc("sine", f * 2.76, t, 1.6, L, 0.1); this.osc("sine", f * 5.4, t, 0.8, L, 0.05); break; }
      case "harp": { this.osc("triangle", f, t, 1.6, L, 0.3); this.osc("sine", f * 2, t, 0.7, L, 0.1); this.osc("sine", f * 3, t, 0.25, L, 0.04); break; }
      case "organ": { for (const [mul, gg] of [[1, 0.18], [2, 0.12], [3, 0.06], [4, 0.05], [0.5, 0.08]]) this.osc("sine", f * mul, t, st * 6, L, gg, 0.06); break; }
      case "strings": { for (const det of [-8, 8]) this.osc("sawtooth", f, t, st * 8, this.lpTo(L, 1600), 0.1, 0.35, det); break; }
      case "choir": { this.choir(f, t, st * 8, L, 0.2); break; }
      case "drone": { this.osc("sine", f, t, 3.5, L, 0.2, 0.6); this.osc("triangle", f * 1.5, t, 3, L, 0.06, 0.8); break; }
      // a lute: a plucked string, bright then dark as it rings
      case "lute": { const c = this.ctx!, lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 2; lp.frequency.setValueAtTime(3200, t); lp.frequency.exponentialRampToValueAtTime(420, t + 0.5); lp.connect(L); this.osc("sawtooth", f, t, 1.4, lp, 0.2, 0.003); this.osc("triangle", f * 2, t, 0.5, L, 0.06, 0.003); break; }
      // a hurdy-gurdy: a buzzy bowed string through a nasal formant, with a little vibrato
      case "gurdy": { const bp = this.bpTo(L, f * 2.5, 3); const o = this.osc("sawtooth", f, t, st * 5, bp, 0.32, 0.08, -4); this.osc("sawtooth", f * 1.003, t, st * 5, bp, 0.16, 0.1, 6); const w = this.ctx!.createOscillator(), wg = this.ctx!.createGain(); w.frequency.value = 5.2; wg.gain.value = 8; w.connect(wg); wg.connect(o.detune); w.start(t + 0.2); w.stop(t + st * 5 + 0.1); break; }
      // a wooden flute: a soft sine with breath, the vibrato comes in late
      case "flute": { const o = this.osc("sine", f * 2, t, st * 4, L, 0.24, 0.07); this.osc("triangle", f * 4, t, st * 2, L, 0.025, 0.05); const w = this.ctx!.createOscillator(), wg = this.ctx!.createGain(); w.frequency.value = 5.5; wg.gain.setValueAtTime(0, t); wg.gain.linearRampToValueAtTime(12, t + st * 2); w.connect(wg); wg.connect(o.detune); w.start(t); w.stop(t + st * 4 + 0.1); this.noiseHit(t, 0.12, f * 4, 0.04, L); break; }
      // a hammered dulcimer: two strings a hair apart, struck
      case "dulcimer": { this.osc("triangle", f, t, 1.8, L, 0.22, 0.002, -5); this.osc("triangle", f, t, 1.8, L, 0.22, 0.002, 6); this.osc("sine", f * 3, t, 0.35, L, 0.05, 0.002); break; }
    }
  }
  private bpTo(to: AudioNode, fq: number, q: number) { const c = this.ctx!, bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = fq; bp.Q.value = q; bp.connect(to); return bp; }
  private lpTo(to: AudioNode, fq: number) { const c = this.ctx!, lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = fq; lp.connect(to); return lp; }
  private choir(f: number, t: number, dur: number, to: AudioNode, gain: number) {
    const c = this.ctx!;
    for (const det of [-7, 0, 7]) {
      const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.detune.value = det;
      const g = c.createGain();
      for (const [fq, q] of [[700, 6], [1150, 8]]) { const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = fq; bp.Q.value = q; o.connect(bp); bp.connect(g); }
      g.connect(to);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.35); g.gain.linearRampToValueAtTime(0.0001, t + dur);
      o.start(t); o.stop(t + dur + 0.05);
    }
  }
  private pad(f: number, t: number, dur: number, gain: number, kind: "saw" | "organ" | "choir" | "sine") {
    const P = this.bus!.pad;
    if (kind === "choir") { this.choir(f, t, dur, P, gain * 0.6); return; }
    const c = this.ctx!;
    const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = kind === "organ" ? 2400 : 900; lp.connect(P);
    for (const det of kind === "sine" ? [0] : [-10, 10]) {
      const o = c.createOscillator(); o.type = kind === "organ" ? "square" : kind === "sine" ? "sine" : "sawtooth"; o.frequency.value = f; o.detune.value = det;
      const g = c.createGain(); o.connect(g); g.connect(lp);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain * (kind === "organ" ? 0.35 : 0.5), t + dur * 0.4); g.gain.linearRampToValueAtTime(0.0001, t + dur);
      o.start(t); o.stop(t + dur + 0.05);
    }
  }
  private tremolo(f: number, t: number, dur: number, to: AudioNode) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    o.type = "sawtooth"; o.frequency.value = f; lfo.frequency.value = 11 + Math.random() * 3; lg.gain.value = 0.04;
    const lp = this.lpTo(to, 3000);
    o.connect(g); g.connect(lp); lfo.connect(lg); lg.connect(g.gain);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05, t + dur * 0.5); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
  }
  private bass(f: number, t: number, dur: number) {
    const C = this.bus!.chase;
    const lp = this.lpTo(C, 420);
    this.osc("sawtooth", f, t, dur, lp, 0.5, 0.004);
    this.osc("sine", f / 2, t, dur, C, 0.4, 0.004);
  }
  private braam(f: number, t: number, dur: number) {
    const c = this.ctx!, C = this.bus!.chase;
    const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(180, t); lp.frequency.linearRampToValueAtTime(900, t + 0.4); lp.frequency.exponentialRampToValueAtTime(200, t + dur);
    const sh = c.createWaveShaper(); const cv = new Float32Array(256); for (let i = 0; i < 256; i++) cv[i] = Math.tanh((i / 128 - 1) * 3); sh.curve = cv;
    lp.connect(sh); sh.connect(C);
    for (const [mul, det] of [[1, -12], [1, 12], [0.5, 0], [1.5, 5]]) this.osc("sawtooth", f * mul, t, dur, lp, 0.14, 0.05, det);
  }
  private drum(k: "taiko" | "hit" | "tick", t: number) {
    const c = this.ctx!, D = this.bus!.drums;
    if (k === "taiko") {
      const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.35);
      o.connect(g); g.connect(D); this.env(g, t, 0.003, 0.9, 0.5); o.start(t); o.stop(t + 0.55);
      this.noiseHit(t, 0.12, 300, 0.3, D);
    } else if (k === "hit") { this.noiseHit(t, 0.25, 1800, 0.45, D); this.osc("square", 190, t, 0.12, D, 0.12); }
    else this.noiseHit(t, 0.04, 7000, 0.12, D);
  }
  private noiseHit(t: number, dur: number, fq: number, gain: number, to: AudioNode) {
    const c = this.ctx!, n = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
    n.buffer = this.noise; bp.type = "bandpass"; bp.frequency.value = fq; bp.Q.value = 0.9;
    n.connect(bp); bp.connect(g); g.connect(to); this.env(g, t, 0.002, gain, dur);
    n.start(t, Math.random() * 0.5); n.stop(t + dur + 0.05);
  }

  dispose() {
    if (this.timer) window.clearInterval(this.timer);
    this.timer = 0;
    const c = this.ctx;
    if (c && this.out) {
      const now = c.currentTime;
      this.out.gain.cancelScheduledValues(now);
      this.out.gain.setTargetAtTime(0.0001, now, 0.1);
      const out = this.out, osc = this.droneOsc;
      window.setTimeout(() => { for (const o of osc) try { o.stop(); } catch { /* stopped */ } try { out.disconnect(); } catch { /* gone */ } }, 600);
    }
    this.ctx = null; this.out = null; this.bus = null; this.song = null; this.droneOsc = [];
  }
}

function compose(spec: SongSpec): Song {
  const r = new Rng(spec.seed);
  const scale = SCALE[spec.mode];
  const bpm = Math.max(48, Math.min(110, spec.bpm)) * (spec.mood === "boss" ? 1.25 : 1);
  // a sparse tune: a few notes per bar, long rests (a horror tune leaves room)
  const phrase = (density: number) => {
    const out: (number | null)[] = Array(32).fill(null);
    let deg = r.pick([0, 2, 4]);
    for (let i = 0; i < 32; i++) {
      const strong = i % 4 === 0;
      if (r.chance(strong ? density : density * 0.3)) { deg += r.pick([-2, -1, -1, 1, 1, 2, 3, -3, 0]); deg = Math.max(-3, Math.min(9, deg)); out[i] = deg; }
    }
    if (out[0] === null) out[0] = 0;
    return out;
  };
  const dens = spec.mood === "title" ? 0.45 : spec.mood === "boss" ? 0.55 : 0.38;
  const motif = phrase(dens), motif2 = phrase(dens);
  // the answer ends on the root
  motif2[28] = 0;
  const oct = spec.band === "drone" || spec.band === "organ" || spec.band === "strings" || spec.band === "choir" || spec.band === "gurdy" ? 0 : 1;
  return { spec, scale, root: spec.root, spb: 60 / bpm, prog: r.pick(PROGS), motif, motif2, bars: 4, oct };
}
