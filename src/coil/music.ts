// Coilfeast — the music, composed live with Web Audio (no music files). Every stage gets its own song, seeded by the
// stage number: the world picks the band (a tarantella for Pizza Plaza, funk at the Donut Diner, koto in Sushi Bay,
// filmi strings in the Biryani Bazaar, a carnival organ, reggae, boardwalk rock, mariachi brass, lo-fi, swing, city
// pop, darkwave, folk, a chamber waltz, a tavern jig, country, EDM and cosmic synths), the seed writes the chords and
// an original melody. The song gets busier when the match heats up (the last circle of the royale, a boss on its last
// hits, the final seconds of the clock) and calmer on the title screen. Notes are scheduled ahead on the audio clock
// (further ahead on phones, so a busy frame never drops notes).
import { audio } from "@/lib/audio";
import { isPhone } from "@/lib/perf";
import { Rng } from "./rng";
import type { Band, Mode } from "./worlds";

const SCALE: Record<Mode, number[]> = {
  maj: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 10], dor: [0, 2, 3, 5, 7, 9, 10], mix: [0, 2, 4, 5, 7, 9, 10],
  lyd: [0, 2, 4, 6, 7, 9, 11], phr: [0, 1, 3, 5, 7, 8, 10], hmin: [0, 2, 3, 5, 7, 8, 11], pent: [0, 2, 4, 7, 9, 12, 14],
};
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

type Voice = "pluck" | "marimba" | "accordion" | "brass" | "bell" | "flute" | "saw" | "square" | "organ" | "strings" | "koto";
interface BandStyle { lead: Voice; second: Voice; bass: "root" | "octave" | "walk" | "drive" | "slow" | "oompah" | "reggae"; drums: string[]; arp: boolean; pad: boolean; swing: number; leadOct: number }
// drums: kick k, snare s, hat h, open hat o, clap c, tom t, shaker x, rim r — 16 sixteenths
const D = {
  four: ["k...h...k...h...", "....s.......s..."],
  rock: ["k.h.h.k.k.h.h.h.", "....s.......s.ss"],
  dance: ["k...k...k...k...", "..o...o...o...o.", "....c.......c..."],
  funk: ["k..k..k...k..k..", "....s..s.r..s...", "hhhhhhhhhhhhhhhh"],
  shuffle: ["k..h..k.h.k..h..", "....s..h....s..."],
  tarantella: ["k..h.hk..h.hk..h", "...s.....s......", "x.xx.xx.xx.xx.x."],
  reggae: ["........k.......", "........s.......", "..h...h...h...h."],
  swing: ["k.......k.......", "....s.......s...", "h..hh..hh..hh..h"],
  half: ["k.......k..k....", "........s.......", "h.h.h.h.h.h.h.h."],
  march: ["k...k...k...k...", "..s...s...s.ss.s"],
  chill: ["k.......k..k....", "....s.......s...", "..h...h...h...h."],
  gallop: ["k.kk..k.k.kk..k.", "....s.......s...", "h.h.h.h.h.h.h.h."],
  waltz: ["k...........k...", "....h...h.......", "....s...s......."],
  latin: ["k..t..k...t.k...", "..s..s....s..s..", "x.x.x.x.x.x.x.x."],
};
const BANDS: Record<Band, BandStyle> = {
  tarantella: { lead: "accordion", second: "pluck", bass: "oompah", drums: D.tarantella, arp: true, pad: false, swing: 0, leadOct: 74 },
  funk: { lead: "brass", second: "pluck", bass: "walk", drums: D.funk, arp: false, pad: true, swing: 0.06, leadOct: 72 },
  koto: { lead: "koto", second: "flute", bass: "slow", drums: D.chill, arp: true, pad: true, swing: 0, leadOct: 74 },
  filmi: { lead: "strings", second: "flute", bass: "drive", drums: D.latin, arp: true, pad: true, swing: 0, leadOct: 74 },
  carnival: { lead: "organ", second: "marimba", bass: "oompah", drums: D.march, arp: true, pad: false, swing: 0, leadOct: 76 },
  reggae: { lead: "pluck", second: "organ", bass: "reggae", drums: D.reggae, arp: false, pad: true, swing: 0.1, leadOct: 74 },
  rock: { lead: "saw", second: "square", bass: "drive", drums: D.rock, arp: false, pad: false, swing: 0, leadOct: 72 },
  mariachi: { lead: "brass", second: "pluck", bass: "oompah", drums: D.latin, arp: true, pad: false, swing: 0, leadOct: 74 },
  lofi: { lead: "bell", second: "pluck", bass: "slow", drums: D.chill, arp: false, pad: true, swing: 0.14, leadOct: 74 },
  swing: { lead: "brass", second: "marimba", bass: "walk", drums: D.swing, arp: false, pad: false, swing: 0.16, leadOct: 72 },
  citypop: { lead: "square", second: "bell", bass: "octave", drums: D.dance, arp: true, pad: true, swing: 0.04, leadOct: 74 },
  darkwave: { lead: "saw", second: "strings", bass: "drive", drums: D.half, arp: true, pad: true, swing: 0, leadOct: 70 },
  folk: { lead: "flute", second: "pluck", bass: "root", drums: D.shuffle, arp: true, pad: false, swing: 0.1, leadOct: 76 },
  chamber: { lead: "strings", second: "pluck", bass: "root", drums: D.waltz, arp: true, pad: true, swing: 0, leadOct: 74 },
  tavern: { lead: "flute", second: "accordion", bass: "oompah", drums: D.gallop, arp: false, pad: false, swing: 0, leadOct: 76 },
  country: { lead: "pluck", second: "square", bass: "walk", drums: D.shuffle, arp: true, pad: false, swing: 0.08, leadOct: 74 },
  edm: { lead: "saw", second: "square", bass: "octave", drums: D.dance, arp: true, pad: true, swing: 0, leadOct: 74 },
  cosmic: { lead: "bell", second: "saw", bass: "slow", drums: D.half, arp: true, pad: true, swing: 0, leadOct: 76 },
};
const PROGS: Record<"major" | "minor", number[][]> = {
  major: [[0, 4, 5, 3], [0, 5, 3, 4], [0, 3, 4, 4], [0, 5, 1, 4], [3, 4, 0, 5], [0, 2, 3, 4], [0, 3, 0, 4]],
  minor: [[0, 5, 2, 6], [0, 3, 4, 4], [0, 6, 5, 6], [0, 3, 6, 4], [5, 6, 0, 0], [0, 2, 3, 4], [0, 5, 3, 4]],
};

export interface SongSpec { seed: number; band: Band; root: number; mode: Mode; bpm: number; mood: "title" | "play" | "boss" }

interface Song {
  spec: SongSpec; style: BandStyle; scale: number[]; root: number; spb: number;
  prog: number[]; progB: number[];
  motifA: (number | null)[]; motifB: (number | null)[]; counter: (number | null)[];
  drums: string[]; bars: number;
}

export class CoilMusic {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private bus: { lead: AudioNode; second: AudioNode; bass: AudioNode; arp: AudioNode; drums: AudioNode; pad: AudioNode } | null = null;
  private noise: AudioBuffer | null = null;
  private song: Song | null = null;
  private t0 = 0; private step = 0; private timer = 0;
  private vol = 0.8;
  /** 0 calm … 1 the match is on a knife edge (adds layers) */
  intensity = 0;

  private ensure(): boolean {
    if (this.ctx && this.out) return true;
    const c = audio.ensure();
    const dest = audio.musicOut;
    if (!c || !dest) return false;
    this.ctx = c;
    this.out = c.createGain(); this.out.gain.value = 0.0001; this.out.connect(dest);
    const pan = (p: number, g: number) => { const n = c.createStereoPanner(); n.pan.value = p; const gg = c.createGain(); gg.gain.value = g; gg.connect(n); n.connect(this.out!); return gg; };
    this.bus = { lead: pan(0.12, 0.2), second: pan(-0.3, 0.12), bass: pan(0, 0.32), arp: pan(-0.4, 0.09), drums: pan(0.04, 0.5), pad: pan(0.35, 0.07) };
    const len = c.sampleRate;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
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
    this.out!.gain.linearRampToValueAtTime(0.0001, now + 0.25);
    this.out!.gain.linearRampToValueAtTime(this.vol, now + 1.2);
    this.t0 = now + 0.3; this.step = 0;
    this.intensity = 0;
    this.timer = window.setInterval(() => this.schedule(), isPhone() ? 50 : 25);
    this.schedule();
  }
  duck(sec: number) {
    if (!this.ctx || !this.out) return;
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(Math.max(0.0001, this.out.gain.value), now);
    this.out.gain.linearRampToValueAtTime(0.16, now + 0.1);
    this.out.gain.linearRampToValueAtTime(this.vol, now + sec);
  }
  stop(fade = 0.4) {
    if (this.timer) { window.clearInterval(this.timer); this.timer = 0; }
    if (!this.ctx || !this.out) return;
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(Math.max(0.0001, this.out.gain.value), now);
    this.out.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.05, fade));
    this.song = null;
  }
  dispose() {
    this.stop(0.2);
    const o = this.out;
    window.setTimeout(() => { try { o?.disconnect(); } catch { /* gone */ } }, 500);
    this.out = null; this.ctx = null; this.bus = null;
  }

  private schedule() {
    const c = this.ctx, s = this.song;
    if (!c || !s || !this.bus) return;
    if (c.state !== "running") { this.t0 = c.currentTime + 0.1; this.step = 0; return; }
    const ahead = isPhone() ? 0.5 : 0.18;
    const st = s.spb / 4;
    while (this.t0 + this.step * st < c.currentTime + ahead) {
      const t = this.t0 + this.step * st + (this.step % 2 === 1 ? s.style.swing * st : 0);
      if (t > c.currentTime - 0.05) this.note(s, this.step, t, st);
      this.step++;
    }
  }

  private note(s: Song, n: number, t: number, st: number) {
    const sx = n % 16, bar = Math.floor(n / 16) % s.bars, half = Math.floor(bar / 8) % 2;
    const prog = half ? s.progB : s.prog;
    const deg = prog[bar % prog.length];
    const chordRoot = s.root + degree(s.scale, deg);
    const B = this.bus!;
    const mood = s.spec.mood, hot = this.intensity;
    for (const lane of s.drums) {
      const ch = lane[sx];
      if (ch === "k") this.kick(t, mood === "boss" ? 1 : 0.85);
      else if (ch === "s") this.snare(t, 0.55);
      else if (ch === "c") this.snare(t, 0.45, true);
      else if (ch === "h") this.hat(t, 0.15, 0.03);
      else if (ch === "o") this.hat(t, 0.13, 0.12);
      else if (ch === "x") this.hat(t, 0.08, 0.05, 5200);
      else if (ch === "r") this.hat(t, 0.2, 0.02, 3000);
      else if (ch === "t") this.voice(B.drums, "pluck", mtof(chordRoot - 12) * 1.5, t, 0.12, 0.35);
    }
    // the match heats up: driving hats, then four-on-the-floor kicks and a crash every phrase
    if (hot > 0.4 && sx % 2 === 1) this.hat(t, 0.1 * hot, 0.03);
    if (hot > 0.75 && sx % 4 === 0) this.kick(t, 0.6);
    if (hot > 0.75 && sx === 0 && bar % 4 === 0) this.hat(t, 0.22, 0.6, 4000);
    if (mood === "title" && n < 64 && sx % 4 !== 0) return;
    // bass
    const bassM = chordRoot - 24;
    const bs = s.style.bass;
    const bpat = bs === "root" ? sx % 8 === 0 : bs === "slow" ? sx === 0 || sx === 10 : bs === "drive" ? sx % 2 === 0 : bs === "walk" ? sx % 4 === 0 : bs === "oompah" ? sx % 4 === 0 : bs === "reggae" ? sx === 2 || sx === 3 || sx === 10 : sx % 4 === 0 || sx % 4 === 2;
    if (bpat) {
      let m = bassM;
      if (bs === "octave" && sx % 4 === 2) m += 12;
      if (bs === "walk") m = bassM + [0, 4, 7, 9][Math.floor(sx / 4)];
      if (bs === "oompah") m = bassM + (sx % 8 === 4 ? 7 : 0);
      if (bs === "drive" && sx % 8 === 6) m += 7;
      this.voice(B.bass, "bass", mtof(m), t, bs === "slow" ? st * 6 : bs === "drive" ? st * 1.6 : st * 2.6, 0.9);
    }
    // oom-pah / reggae skank: the chord on the off-beats
    if ((bs === "oompah" && sx % 4 === 2) || (bs === "reggae" && (sx === 4 || sx === 12))) for (const k of [2, 4]) this.voice(B.second, s.style.second === "organ" ? "organ" : "pluck", mtof(s.root + 12 + degree(s.scale, deg + k)), t, st * 1.2, 0.32);
    // arpeggio
    if (s.style.arp && (mood !== "title" ? sx % 2 === 1 : sx % 4 === 2)) {
      const tones = [0, 2, 4, 7].map((k) => degree(s.scale, deg + k));
      const m = s.root + 12 + (tones[(n >> 1) % tones.length] % 24);
      this.voice(B.arp, s.style.second === "marimba" ? "marimba" : "pluck", mtof(m), t, st * 0.9, 0.5);
    }
    if (s.style.pad && sx === 0) for (const k of [0, 2, 4]) this.voice(B.pad, "pad", mtof(s.root + degree(s.scale, deg + k)), t, st * 15, 0.55);
    // lead: A A' B A, with a counter-line from the second voice in the B section and when the match heats up
    const phrase = Math.floor(bar / 2) % 4;
    const motif = phrase === 2 ? s.motifB : s.motifA;
    const idx = (bar % 2) * 16 + sx;
    const step = motif[idx];
    if (step !== null && step !== undefined && !(mood === "title" && n % 64 > 48)) {
      const lift = phrase === 1 && idx > 20 ? 2 : 0;
      const m = s.style.leadOct + (s.root % 12) - 60 + degree(s.scale, step + lift + Math.floor(deg / 2));
      let len = 1;
      while (idx + len < 32 && motif[idx + len] === null && len < 4) len++;
      this.voice(B.lead, s.style.lead, mtof(m), t, st * len * 0.92, 0.55);
    }
    const cs = s.counter[idx];
    if ((phrase === 2 || hot > 0.55) && cs !== null && cs !== undefined) {
      const m = s.style.leadOct - 12 + (s.root % 12) - 60 + degree(s.scale, cs + Math.floor(deg / 2));
      this.voice(B.second, s.style.second, mtof(m), t, st * 1.8, 0.42);
    }
  }

  /** one note in one of the instrument voices */
  private voice(dest: AudioNode, v: Voice | "bass" | "pad", f: number, t: number, dur: number, vel: number) {
    const c = this.ctx!;
    const g = c.createGain();
    let out: AudioNode = g;
    const osc = (type: OscillatorType, mul = 1, det = 0, gain = 1) => {
      const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f * mul, t); if (det) o.detune.value = det;
      const og = c.createGain(); og.gain.value = gain; o.connect(og); og.connect(g); o.start(t); o.stop(t + dur + 0.12);
      return o;
    };
    let attack = 0.005, sustain = 0.35, release = 0.05;
    switch (v) {
      case "pluck": osc("triangle"); osc("sine", 2, 0, 0.3); sustain = 0.08; break;
      case "koto": { const o = osc("triangle"); osc("sawtooth", 1, 3, 0.15); o.frequency.setValueAtTime(f * 1.02, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.06); sustain = 0.06; break; }
      case "marimba": osc("sine"); osc("sine", 4, 0, 0.18); sustain = 0.04; break;
      case "bell": osc("sine"); osc("sine", 3.01, 0, 0.25); sustain = 0.05; release = 0.2; break;
      case "accordion": osc("square", 1, -6, 0.35); osc("sawtooth", 1, 7, 0.35); attack = 0.02; sustain = 0.6; break;
      case "organ": osc("sine"); osc("sine", 2, 0, 0.5); osc("sine", 3, 0, 0.25); attack = 0.01; sustain = 0.7; break;
      case "brass": { osc("sawtooth"); osc("sawtooth", 1, 9, 0.5); const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(f * 1.5, t); lp.frequency.linearRampToValueAtTime(f * 5, t + 0.06); lp.frequency.linearRampToValueAtTime(f * 3, t + dur); g.connect(lp); out = lp; attack = 0.03; sustain = 0.6; break; }
      case "strings": { osc("sawtooth", 1, -8, 0.5); osc("sawtooth", 1, 8, 0.5); const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = Math.min(6000, f * 4); g.connect(lp); out = lp; attack = 0.07; sustain = 0.75; release = 0.15; break; }
      case "flute": { const o = osc("sine"); osc("triangle", 2, 0, 0.12); const lfo = c.createOscillator(); lfo.frequency.value = 5.2; const lg = c.createGain(); lg.gain.value = f * 0.012; lfo.connect(lg); lg.connect(o.frequency); lfo.start(t + 0.1); lfo.stop(t + dur + 0.1); attack = 0.04; sustain = 0.7; break; }
      case "saw": { osc("sawtooth"); osc("sawtooth", 1, 12, 0.6); const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = Math.min(7000, f * 6); g.connect(lp); out = lp; sustain = 0.5; break; }
      case "square": osc("square", 1, 0, 0.6); sustain = 0.4; break;
      case "bass": osc("triangle"); osc("sine", 0.5, 0, 0.5); sustain = 0.5; break;
      case "pad": osc("sawtooth", 1, -10, 0.4); osc("sawtooth", 1, 10, 0.4); attack = 0.3; sustain = 0.8; release = 0.3; { const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1600; g.connect(lp); out = lp; } break;
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vel, t + attack);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vel * sustain), t + Math.max(attack + 0.02, dur));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + release);
    out.connect(dest);
  }
  private kick(t: number, v: number) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(g); g.connect(this.bus!.drums); o.start(t); o.stop(t + 0.2);
  }
  private snare(t: number, v: number, clap = false) {
    const c = this.ctx!, n = c.createBufferSource(); n.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = clap ? 1400 : 2200; f.Q.value = 0.8;
    const g = c.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (clap ? 0.12 : 0.16));
    n.connect(f); f.connect(g); g.connect(this.bus!.drums); n.start(t, Math.random() * 0.5); n.stop(t + 0.2);
  }
  private hat(t: number, v: number, dur: number, hp = 7000) {
    const c = this.ctx!, n = c.createBufferSource(); n.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = "highpass"; f.frequency.value = hp;
    const g = c.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(f); f.connect(g); g.connect(this.bus!.drums); n.start(t, Math.random() * 0.5); n.stop(t + dur + 0.02);
  }
}

function degree(scale: number[], d: number) {
  const n = scale.length;
  const o = Math.floor(d / n), i = ((d % n) + n) % n;
  return o * 12 + scale[i];
}

function compose(spec: SongSpec): Song {
  const r = new Rng(spec.seed * 2654435761);
  const style = { ...BANDS[spec.band] };
  let mode = spec.mode;
  if (spec.mood === "boss") mode = mode === "maj" || mode === "lyd" || mode === "mix" ? "min" : mode === "pent" ? "hmin" : mode;
  const scale = SCALE[mode];
  const minorish = mode === "min" || mode === "dor" || mode === "phr" || mode === "hmin";
  const progs = PROGS[minorish ? "minor" : "major"];
  const prog = r.pick(progs), progB = r.pick(progs);
  const root = spec.root + r.pick([0, 2, -3, 5, -2, 3]);
  const bpm = spec.bpm * (spec.mood === "boss" ? 1.12 : spec.mood === "title" ? 0.85 : 1) * (0.94 + r.next() * 0.12);
  const drums = spec.mood === "boss" ? [...D.gallop] : r.chance(0.2) ? r.pick(Object.values(D)) : style.drums;
  if (spec.mood === "boss") { style.lead = "brass"; style.bass = "drive"; style.pad = true; }
  // the lead and second voice swap now and then, so a world's songs don't all sound alike
  if (spec.mood === "play" && r.chance(0.25)) { const l = style.lead; style.lead = style.second; style.second = l; }
  return { spec, style, scale, root, spb: 60 / bpm, prog, progB, motifA: motif(r, 0), motifB: motif(r, 2), counter: motif(r, -2), drums, bars: 16 };
}

function motif(r: Rng, shift: number): (number | null)[] {
  const cells = [[1, 0, 0, 0], [1, 0, 1, 0], [1, 1, 1, 0], [1, 0, 0, 1], [0, 0, 1, 0], [1, 1, 0, 1], [1, 0, 1, 1]];
  const out: (number | null)[] = [];
  let d = r.pick([0, 2, 4]) + shift;
  for (let beat = 0; beat < 8; beat++) {
    const cell = beat === 7 ? [1, 0, 0, 0] : r.pick(cells);
    for (let k = 0; k < 4; k++) {
      if (!cell[k]) { out.push(null); continue; }
      const strong = k === 0 && beat % 2 === 0;
      if (strong) d = r.pick([0, 2, 4, 7]) + shift;
      else d += r.pick([-2, -1, -1, 1, 1, 2, 3]);
      d = Math.max(-3, Math.min(9, d));
      out.push(beat === 7 ? shift : d);
    }
  }
  return out;
}
