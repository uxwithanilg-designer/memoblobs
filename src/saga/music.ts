// Pixel Snake Saga — chiptune music, composed live with Web Audio (no music files). Every stage gets its own song,
// seeded by the stage number: the land picks the band (tempo, groove, lead voice, bass style), the seed writes the
// chords and an original melody, so the music changes with every stage and never loops the same tune for long.
// Boss stages play a darker, faster version; the title screen a calm one. Notes are scheduled ahead on the audio
// clock (further ahead on phones, so a busy frame never drops notes).
import { audio } from "@/lib/audio";
import { isPhone } from "@/lib/perf";
import type { Band, Mode } from "./lands";
import { Rng } from "./rng";

const SCALE: Record<Mode, number[]> = {
  maj: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 10], dor: [0, 2, 3, 5, 7, 9, 10], mix: [0, 2, 4, 5, 7, 9, 10],
  lyd: [0, 2, 4, 6, 7, 9, 11], phr: [0, 1, 3, 5, 7, 8, 10], hmin: [0, 2, 3, 5, 7, 8, 11], pent: [0, 2, 4, 7, 9, 12, 14],
};
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

type Lead = "square" | "pulse" | "triangle" | "bell" | "saw";
interface BandStyle { lead: Lead; bass: "root" | "octave" | "walk" | "drive" | "slow"; drums: string[]; arp: boolean; pad: boolean; swing: number; leadOct: number }
// drums: kick k, snare s, hat h, open hat o, clap c, tom t — 16 sixteenths
const D = {
  four: ["k...h...k...h...", "....s.......s..."],
  rock: ["k.h.h.k.k.h.h.h.", "....s.......s.ss"],
  dance: ["k...k...k...k...", "..h...h...h...h.", "....c.......c..."],
  shuffle: ["k..h..k.h.k..h..", "....s..h....s..."],
  half: ["k.......k..k....", "........s.......", "h.h.h.h.h.h.h.h."],
  march: ["k...k...k...k...", "..s...s...s.ss.s"],
  tribal: ["k..t..k...t.k.t.", "h.hh.h.hh.h.h.hh"],
  chill: ["k.......k.......", "....s.......s...", "..h...h...h...h."],
  gallop: ["k.kk..k.k.kk..k.", "....s.......s...", "h.h.h.h.h.h.h.h."],
};
const BANDS: Record<Band, BandStyle> = {
  bright: { lead: "pulse", bass: "octave", drums: D.four, arp: true, pad: false, swing: 0, leadOct: 72 },
  swamp: { lead: "triangle", bass: "walk", drums: D.shuffle, arp: false, pad: true, swing: 0.12, leadOct: 72 },
  desert: { lead: "saw", bass: "drive", drums: D.tribal, arp: true, pad: false, swing: 0, leadOct: 74 },
  surf: { lead: "square", bass: "walk", drums: D.rock, arp: true, pad: false, swing: 0, leadOct: 72 },
  frost: { lead: "bell", bass: "slow", drums: D.chill, arp: true, pad: true, swing: 0, leadOct: 76 },
  forge: { lead: "saw", bass: "drive", drums: D.gallop, arp: false, pad: false, swing: 0, leadOct: 70 },
  synth: { lead: "pulse", bass: "drive", drums: D.dance, arp: true, pad: true, swing: 0, leadOct: 72 },
  sweet: { lead: "square", bass: "octave", drums: D.dance, arp: true, pad: false, swing: 0, leadOct: 76 },
  spooky: { lead: "triangle", bass: "walk", drums: D.half, arp: true, pad: true, swing: 0.1, leadOct: 72 },
  temple: { lead: "bell", bass: "root", drums: D.tribal, arp: false, pad: true, swing: 0, leadOct: 74 },
  cavern: { lead: "bell", bass: "slow", drums: D.half, arp: true, pad: true, swing: 0, leadOct: 76 },
  machine: { lead: "pulse", bass: "drive", drums: D.march, arp: true, pad: false, swing: 0, leadOct: 72 },
  sky: { lead: "triangle", bass: "octave", drums: D.chill, arp: true, pad: true, swing: 0, leadOct: 76 },
  lumen: { lead: "bell", bass: "walk", drums: D.chill, arp: true, pad: true, swing: 0.08, leadOct: 74 },
  tomb: { lead: "saw", bass: "root", drums: D.tribal, arp: false, pad: true, swing: 0, leadOct: 72 },
  bloom: { lead: "triangle", bass: "walk", drums: D.shuffle, arp: true, pad: false, swing: 0.14, leadOct: 76 },
  storm: { lead: "square", bass: "drive", drums: D.rock, arp: false, pad: true, swing: 0, leadOct: 72 },
  toy: { lead: "square", bass: "octave", drums: D.march, arp: true, pad: false, swing: 0, leadOct: 76 },
  space: { lead: "pulse", bass: "slow", drums: D.half, arp: true, pad: true, swing: 0, leadOct: 74 },
  dragon: { lead: "saw", bass: "drive", drums: D.gallop, arp: true, pad: true, swing: 0, leadOct: 72 },
};
const PROGS: Record<"major" | "minor", number[][]> = {
  major: [[0, 4, 5, 3], [0, 5, 3, 4], [0, 3, 4, 4], [0, 5, 1, 4], [3, 4, 0, 5], [0, 2, 3, 4]],
  minor: [[0, 5, 2, 6], [0, 3, 4, 4], [0, 6, 5, 6], [0, 3, 6, 4], [5, 6, 0, 0], [0, 2, 3, 4]],
};

export interface SongSpec { seed: number; band: Band; root: number; mode: Mode; bpm: number; mood: "title" | "play" | "boss" }

interface Song {
  spec: SongSpec; style: BandStyle; scale: number[]; root: number; spb: number;
  prog: number[]; progB: number[];
  /** per 2-bar phrase: 32 sixteenths of scale steps (null = rest) */
  motifA: (number | null)[]; motifB: (number | null)[];
  drums: string[]; bars: number;
}

export class SagaMusic {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private bus: { lead: AudioNode; bass: AudioNode; arp: AudioNode; drums: AudioNode; pad: AudioNode } | null = null;
  private noise: AudioBuffer | null = null;
  private pulse: PeriodicWave | null = null; private pulse2: PeriodicWave | null = null;
  private song: Song | null = null;
  private t0 = 0; private step = 0; private timer = 0;
  private vol = 0.8;

  private ensure(): boolean {
    if (this.ctx && this.out) return true;
    const c = audio.ensure();
    const dest = audio.musicOut;
    if (!c || !dest) return false;
    this.ctx = c;
    this.out = c.createGain(); this.out.gain.value = 0.0001; this.out.connect(dest);
    const pan = (p: number, g: number) => { const n = c.createStereoPanner(); n.pan.value = p; const gg = c.createGain(); gg.gain.value = g; gg.connect(n); n.connect(this.out!); return gg; };
    this.bus = { lead: pan(0.08, 0.2), bass: pan(0, 0.34), arp: pan(-0.35, 0.1), drums: pan(0.05, 0.5), pad: pan(0.3, 0.07) };
    const len = c.sampleRate;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const pw = (duty: number) => { const re = [0], im = [0]; for (let k = 1; k < 24; k++) { re.push((2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty)); im.push(0); } return c.createPeriodicWave(new Float32Array(re), new Float32Array(im)); };
    this.pulse = pw(0.25); this.pulse2 = pw(0.125);
    return true;
  }

  /** compose and start a song (a short cross-fade from the last one) */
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
    this.timer = window.setInterval(() => this.schedule(), isPhone() ? 50 : 25);
    this.schedule();
  }
  /** a quick lift for the stage clear (the song keeps going underneath the fanfare, quieter) */
  duck(sec: number) {
    if (!this.ctx || !this.out) return;
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(Math.max(0.0001, this.out.gain.value), now);
    this.out.gain.linearRampToValueAtTime(0.18, now + 0.1);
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
    const mood = s.spec.mood;
    // drums
    for (const lane of s.drums) {
      const ch = lane[sx];
      if (ch === "k") this.kick(t, mood === "boss" ? 1 : 0.85);
      else if (ch === "s") this.snare(t, 0.55);
      else if (ch === "c") this.snare(t, 0.45, true);
      else if (ch === "h") this.hat(t, 0.16, 0.03);
      else if (ch === "o") this.hat(t, 0.14, 0.12);
      else if (ch === "t") this.tone(B.drums, "triangle", mtof(chordRoot - 12) * 1.5, t, 0.12, 0.35, 0, true);
    }
    if (mood === "title" && n < 64 && sx % 4 !== 0) return; // the title song starts sparse
    // bass
    const bassM = chordRoot - 24;
    const bs = s.style.bass;
    const bpat = bs === "root" ? sx % 8 === 0 : bs === "slow" ? sx === 0 || sx === 10 : bs === "drive" ? sx % 2 === 0 : bs === "walk" ? sx % 4 === 0 : sx % 4 === 0 || sx % 4 === 2;
    if (bpat) {
      let m = bassM;
      if (bs === "octave" && sx % 4 === 2) m += 12;
      if (bs === "walk") m = bassM + [0, 7, 12, 7][Math.floor(sx / 4)];
      if (bs === "drive" && sx % 8 === 6) m += 7;
      this.tone(B.bass, "triangle", mtof(m), t, bs === "slow" ? st * 6 : bs === "drive" ? st * 1.6 : st * 3, 0.9, 0);
    }
    // arpeggio
    if (s.style.arp && mood !== "title" ? sx % 2 === 1 : s.style.arp && sx % 4 === 2) {
      const tones = [0, 2, 4, 7].map((k) => degree(s.scale, deg + k));
      const m = s.root + 12 + tones[(n >> 1) % tones.length] % 24;
      this.tone(B.arp, "pulse2", mtof(m), t, st * 0.8, 0.5, 0);
    }
    // pad: the chord, held per bar
    if (s.style.pad && sx === 0) for (const k of [0, 2, 4]) this.tone(B.pad, "saw", mtof(s.root + degree(s.scale, deg + k)), t, st * 15, 0.55, 0.3);
    // lead melody: A A' B A
    const phrase = Math.floor(bar / 2) % 4;
    const motif = phrase === 2 ? s.motifB : s.motifA;
    const idx = (bar % 2) * 16 + sx;
    const step = motif[idx];
    if (step !== null && step !== undefined && !(mood === "title" && n % 64 > 48)) {
      const lift = phrase === 1 && idx > 20 ? 2 : 0;
      const m = s.style.leadOct + (s.root % 12) - 60 + degree(s.scale, step + lift + Math.floor(deg / 2));
      let len = 1;
      while (idx + len < 32 && motif[idx + len] === null && len < 4) len++;
      const L = s.style.lead;
      this.tone(B.lead, L === "pulse" ? "pulse" : L === "bell" ? "sine" : L, mtof(m), t, st * len * 0.92, L === "bell" ? 0.7 : 0.55, L === "bell" ? 0 : 0.04, false, L === "bell");
    }
  }

  private tone(dest: AudioNode, type: OscillatorType | "pulse" | "pulse2" | "saw", f: number, t: number, dur: number, vel: number, attack: number, drop = false, bell = false) {
    const c = this.ctx!;
    const o = c.createOscillator();
    if (type === "pulse" && this.pulse) o.setPeriodicWave(this.pulse);
    else if (type === "pulse2" && this.pulse2) o.setPeriodicWave(this.pulse2);
    else o.type = type === "saw" ? "sawtooth" : (type as OscillatorType);
    o.frequency.setValueAtTime(f, t);
    if (drop) o.frequency.exponentialRampToValueAtTime(f * 0.5, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.005 + attack);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vel * (bell ? 0.05 : 0.35)), t + Math.max(0.02, dur));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);
    o.connect(g); g.connect(dest);
    if (bell) { const o2 = c.createOscillator(); o2.frequency.setValueAtTime(f * 3.01, t); const g2 = c.createGain(); g2.gain.setValueAtTime(vel * 0.25, t); g2.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.6); o2.connect(g2); g2.connect(dest); o2.start(t); o2.stop(t + dur + 0.1); }
    o.start(t); o.stop(t + dur + 0.08);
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
    if (!clap) this.tone(this.bus!.drums, "triangle", 190, t, 0.07, 0.3, 0, true);
  }
  private hat(t: number, v: number, dur: number) {
    const c = this.ctx!, n = c.createBufferSource(); n.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 7000;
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
  // the key moves a little with the seed so neighbouring stages differ
  const root = spec.root + r.pick([0, 2, -3, 5, -2]);
  const bpm = spec.bpm * (spec.mood === "boss" ? 1.12 : spec.mood === "title" ? 0.85 : 1) * (0.94 + r.next() * 0.12);
  const drums = spec.mood === "boss" ? [...D.gallop] : r.chance(0.2) ? r.pick(Object.values(D)) : style.drums;
  if (spec.mood === "boss") { style.lead = "saw"; style.bass = "drive"; }
  return { spec, style, scale, root, spb: 60 / bpm, prog, progB, motifA: motif(r, 0), motifB: motif(r, 2), drums, bars: 16 };
}

/** a 2-bar melody (32 sixteenths): rhythm cells, chord-tone landings, a small range, a cadence at the end */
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
      out.push(beat === 7 ? 0 : d);
    }
  }
  return out;
}
