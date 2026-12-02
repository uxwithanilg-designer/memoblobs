// Chomp Reef — music, composed live with Web Audio (no music files). Every stage gets its own song, seeded by the
// stage number: the sea picks the band — a groove (calypso, reggae one-drop, island pop, chillwave, surf rock, a sea
// shanty, swing, taiko, city pop, trance…), a lead voice, a bass and how the chords are played — and the seed writes
// the chords and an original melody (intro, melody, variation, bridge). Everything melodic goes through a soft
// underwater echo; the deeper you swim the more the water muffles it. Boss stages play darker and faster.
import { audio } from "@/lib/audio";
import { isPhone } from "@/lib/perf";
import { Rng } from "./core";
import type { Band, Mode } from "./lands";

const SCALE: Record<Mode, number[]> = {
  maj: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 10], dor: [0, 2, 3, 5, 7, 9, 10], mix: [0, 2, 4, 5, 7, 9, 10],
  lyd: [0, 2, 4, 6, 7, 9, 11], phr: [0, 1, 3, 5, 7, 8, 10], hmin: [0, 2, 3, 5, 7, 8, 11], pent: [0, 2, 4, 7, 9, 12, 14],
};
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

type Lead = "marimba" | "kalimba" | "flute" | "brass" | "organ" | "pluck" | "steel" | "synth" | "bell" | "whistle";
type Bass = "fm" | "slap" | "sub" | "tuba" | "upright";
type Chords = "pad" | "stab" | "skank" | "arp" | "keys" | "none";
// drums — k kick, s snare, c clap, h hat, o open hat, r rim, b wood block, g conga, w shaker, x cowbell
interface Style { lead: Lead; bass: Bass; chords: Chords; drums: string[]; swing: number; oct: number; steps: number; oompah?: boolean }
const S: Record<Band, Style> = {
  calypso: { lead: "steel", bass: "upright", chords: "skank", drums: ["k..k..k.k..k..k.", "....s.......s...", "w.w.w.w.w.w.w.w."], swing: 0.05, oct: 74, steps: 16 },
  reggae: { lead: "organ", bass: "sub", chords: "skank", drums: ["........k.......", "........s.......", "..h...h...h...h."], swing: 0.08, oct: 72, steps: 16 },
  islandpop: { lead: "pluck", bass: "fm", chords: "stab", drums: ["k...k...k...k...", "....c.......c...", "..o...o...o...o."], swing: 0, oct: 76, steps: 16 },
  chillwave: { lead: "synth", bass: "sub", chords: "pad", drums: ["k.......k..k....", "....s.......s...", "h.h.h.h.h.h.h.h."], swing: 0.1, oct: 72, steps: 16 },
  surfrock: { lead: "pluck", bass: "slap", chords: "stab", drums: ["k...k.k.k...k...", "....s.......s...", "h.h.h.h.h.h.h.h."], swing: 0, oct: 72, steps: 16 },
  lofi: { lead: "bell", bass: "upright", chords: "keys", drums: ["k......k..k.....", "....s.......s...", "..h...h...h...h."], swing: 0.18, oct: 74, steps: 16 },
  bossa: { lead: "marimba", bass: "upright", chords: "keys", drums: ["k..k..k.k..k..k.", "..r..r....r..r..", "w.w.w.w.w.w.w.w."], swing: 0.06, oct: 74, steps: 16 },
  dub: { lead: "whistle", bass: "sub", chords: "skank", drums: ["k.......k.......", "........s.......", "..o...o...o...o."], swing: 0.05, oct: 74, steps: 16 },
  ambient: { lead: "bell", bass: "sub", chords: "pad", drums: ["k...............", "................", "b.......b......."], swing: 0, oct: 76, steps: 16 },
  synthwave: { lead: "synth", bass: "fm", chords: "arp", drums: ["k...k...k...k...", "....s.......s...", "hhhhhhhhhhhhhhhh"], swing: 0, oct: 72, steps: 16 },
  shanty: { lead: "whistle", bass: "tuba", chords: "stab", drums: ["k.....k.....", "...s.....s..", "w.w.w.w.w.w."], swing: 0, oct: 76, steps: 12, oompah: true },
  swing: { lead: "brass", bass: "upright", chords: "keys", drums: ["k.....k.....", "...s.....s..", "h..h.hh..h.h"], swing: 0.12, oct: 72, steps: 12 },
  funk: { lead: "brass", bass: "slap", chords: "stab", drums: ["k..k...k.k..k...", "....s.......s...", "hhhhhhhhhhhhhhhh", "......r.....r..."], swing: 0.06, oct: 72, steps: 16 },
  dreampop: { lead: "bell", bass: "sub", chords: "pad", drums: ["k.......k.......", "....c.......c...", "..h...h...h...h."], swing: 0, oct: 76, steps: 16 },
  taiko: { lead: "pluck", bass: "fm", chords: "none", drums: ["k..k..k.k.......", "g.g.g.gg.g.g.g.g", "....x.......x..."], swing: 0, oct: 74, steps: 16 },
  citypop: { lead: "synth", bass: "slap", chords: "keys", drums: ["k...k...k...k...", "....s.......s...", "h.hhh.hhh.hhh.hh"], swing: 0.04, oct: 74, steps: 16 },
  trance: { lead: "synth", bass: "fm", chords: "arp", drums: ["k...k...k...k...", "..o...o...o...o.", "....c.......c..."], swing: 0, oct: 74, steps: 16 },
  spooky: { lead: "organ", bass: "tuba", chords: "pad", drums: ["k.......k..k....", "....s.......s...", "b.....b.....b..."], swing: 0.1, oct: 70, steps: 16 },
  baroque: { lead: "pluck", bass: "upright", chords: "arp", drums: ["k.......k.......", "........s.......", "h...h...h...h..."], swing: 0, oct: 76, steps: 16 },
  epic: { lead: "brass", bass: "tuba", chords: "pad", drums: ["k.kk..k.k.kk..k.", "....s.......s...", "h.h.h.h.h.h.h.h."], swing: 0, oct: 70, steps: 16 },
};
const PROGS: Record<"major" | "minor", number[][]> = {
  major: [[0, 4, 5, 3], [0, 5, 3, 4], [0, 3, 4, 4], [0, 5, 1, 4], [3, 4, 0, 5], [0, 2, 3, 4]],
  minor: [[0, 5, 2, 6], [0, 3, 4, 4], [0, 6, 5, 6], [0, 3, 6, 4], [5, 6, 0, 0], [0, 2, 3, 4]],
};

export interface SongSpec { seed: number; band: Band; root: number; mode: Mode; bpm: number; mood: "title" | "play" | "boss" }
interface Song { spec: SongSpec; st: Style; scale: number[]; root: number; spb: number; prog: number[]; progB: number[]; motifA: (number | null)[]; motifB: (number | null)[]; counter: (number | null)[]; bars: number }

export class ReefMusic {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private lp: BiquadFilterNode | null = null;
  private bus: { lead: AudioNode; bass: AudioNode; chord: AudioNode; drums: AudioNode } | null = null;
  private noise: AudioBuffer | null = null;
  private pulse: PeriodicWave | null = null;
  private song: Song | null = null;
  private t0 = 0; private step = 0; private timer = 0;
  private vol = 0.8;
  private muffle = 0;

  private ensure(): boolean {
    if (this.ctx && this.out) return true;
    const c = audio.ensure();
    const dest = audio.musicOut;
    if (!c || !dest) return false;
    this.ctx = c;
    this.out = c.createGain(); this.out.gain.value = 0.0001;
    this.lp = c.createBiquadFilter(); this.lp.type = "lowpass"; this.lp.frequency.value = 16000; this.lp.Q.value = 0.4;
    this.out.connect(this.lp); this.lp.connect(dest);
    const pan = (p: number, g: number) => { const n = c.createStereoPanner(); n.pan.value = p; const gg = c.createGain(); gg.gain.value = g; gg.connect(n); n.connect(this.out!); return gg; };
    this.bus = { lead: pan(0.12, 0.24), bass: pan(-0.05, 0.36), chord: pan(-0.3, 0.12), drums: pan(0.04, 0.5) };
    // an underwater echo: lead and chords are sent into a dark feedback delay
    const dl = c.createDelay(1), fb = c.createGain(), lp = c.createBiquadFilter(), wet = c.createGain();
    dl.delayTime.value = 0.27; fb.gain.value = 0.32; lp.type = "lowpass"; lp.frequency.value = 1800; wet.gain.value = 0.42;
    dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet); wet.connect(this.out!);
    this.bus.lead.connect(dl); this.bus.chord.connect(dl);
    const len = c.sampleRate;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const re = [0], im = [0];
    for (let k = 1; k < 24; k++) { re.push((2 / (k * Math.PI)) * Math.sin(k * Math.PI * 0.25)); im.push(0); }
    this.pulse = c.createPeriodicWave(new Float32Array(re), new Float32Array(im));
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
    this.timer = window.setInterval(() => this.schedule(), isPhone() ? 50 : 25);
    this.schedule();
  }
  /** 0 = open (the surface, the sky) .. 1 = deep underground (muffled) */
  setMuffle(k: number) {
    if (!this.ctx || !this.lp || Math.abs(k - this.muffle) < 0.02) return;
    this.muffle = k;
    const f = 16000 * Math.pow(3200 / 16000, Math.max(0, Math.min(1, k)));
    this.lp.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.25);
  }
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
    const o = this.out, l = this.lp;
    window.setTimeout(() => { try { o?.disconnect(); l?.disconnect(); } catch { /* gone */ } }, 500);
    this.out = null; this.lp = null; this.ctx = null; this.bus = null;
  }

  private schedule() {
    const c = this.ctx, s = this.song;
    if (!c || !s || !this.bus) return;
    if (c.state !== "running") { this.t0 = c.currentTime + 0.1; this.step = 0; return; }
    const ahead = isPhone() ? 0.5 : 0.18;
    const st = s.spb / 4;
    while (this.t0 + this.step * st < c.currentTime + ahead) {
      const t = this.t0 + this.step * st + (this.step % 2 === 1 ? s.st.swing * st : 0);
      if (t > c.currentTime - 0.05) this.note(s, this.step, t, st);
      this.step++;
    }
  }

  private note(s: Song, n: number, t: number, st: number) {
    const N = s.st.steps;
    const sx = n % N, barN = Math.floor(n / N), bar = barN % s.bars;
    // sections: 0-3 intro, 4-11 melody (A, then A with B), 12-15 bridge
    const sec = bar < 4 ? 0 : bar < 12 ? 1 : 2;
    const prog = sec === 2 ? s.progB : s.prog;
    const deg = prog[bar % prog.length];
    const chordRoot = s.root + degree(s.scale, deg);
    const B = this.bus!, mood = s.spec.mood, Y = s.st;
    // drums (the bridge thins them out; the title song only keeps a pulse)
    for (let li = 0; li < Y.drums.length; li++) {
      const ch = Y.drums[li][sx % Y.drums[li].length];
      if (ch === "." || (sec === 2 && li > 1 && sx % 4 !== 0) || (mood === "title" && li > 0 && barN < 2)) continue;
      if (ch === "k") this.kick(t, mood === "boss" ? 1 : 0.85);
      else if (ch === "s") this.snare(t, 0.5);
      else if (ch === "c") this.noiseHit(t, 0.42, "bandpass", 1300, 0.12);
      else if (ch === "h") this.noiseHit(t, 0.14, "highpass", 7500, 0.03);
      else if (ch === "o") this.noiseHit(t, 0.12, "highpass", 6500, 0.14);
      else if (ch === "w") this.noiseHit(t, 0.08, "bandpass", 5200, 0.05);
      else if (ch === "r") this.tone(B.drums, "square", 1650, t, 0.02, 0.12, 0);
      else if (ch === "b") this.tone(B.drums, "sine", 880, t, 0.05, 0.4, 0);
      else if (ch === "g") this.tone(B.drums, "sine", sx % 3 === 0 ? 220 : 330, t, 0.12, 0.45, 0, 0.6);
      else if (ch === "x") { this.tone(B.drums, "square", 540, t, 0.08, 0.1, 0); this.tone(B.drums, "square", 800, t, 0.08, 0.08, 0); }
    }
    // bass
    const bm = chordRoot - 24;
    if (Y.oompah) { if (sx % 4 === 0) this.bass(Y.bass, mtof(bm + (sx % 8 === 4 ? 7 : 0)), t, st * 1.5); }
    else {
      const hit = Y.bass === "slap" ? sx % 4 === 0 || sx === 6 || sx === 11 || sx === 14 : Y.bass === "sub" ? sx === 0 || sx === 7 || sx === 10 : Y.bass === "upright" ? sx % 4 === 0 : sx % 4 === 0 || sx === 10;
      if (hit) this.bass(Y.bass, mtof(bm + (Y.bass === "upright" && sx === 8 ? 7 : Y.bass === "slap" && sx === 14 ? 12 : 0)), t, Y.bass === "sub" ? st * 5 : st * 2.2);
    }
    if (mood === "title" && barN < 2) return;
    // chords
    const tri = [0, 2, 4].map((k) => s.root + degree(s.scale, deg + k));
    if (Y.chords === "pad" && sx === 0) for (const m of tri) this.pad(mtof(m), t, s.spb * (N / 4) * 0.98);
    else if (Y.chords === "stab" && (sx === 4 || sx === 12 || (sec === 1 && sx === 14))) for (const m of tri) this.tone(B.chord, "sawtooth", mtof(m), t, st * 0.9, 0.22, 0, 0, 2400);
    else if (Y.chords === "skank" && sx % 4 === 2) for (const m of tri) this.tone(B.chord, "square", mtof(m + 12), t, st * 0.6, 0.16, 0, 0, 3200);
    else if (Y.chords === "keys" && (sx === 0 || sx === 6 || sx === 10)) for (const m of tri) { this.tone(B.chord, "sine", mtof(m), t, st * 3, 0.32, 0.004); this.tone(B.chord, "triangle", mtof(m + 12), t, st * 1.5, 0.08, 0.004); }
    else if (Y.chords === "arp" && sx % 2 === 0) { const tones = [0, 2, 4, 7].map((k) => degree(s.scale, deg + k)); this.tone(B.chord, "triangle", mtof(s.root + 12 + tones[(n >> 1) % 4]), t, st * 0.9, 0.3, 0, 0, 3000); }
    // the lead: silent in the intro, A then B in the melody, the counter line in the bridge
    if (sec === 0) return;
    const motif = sec === 2 ? s.counter : Math.floor(bar / 2) % 4 === 2 ? s.motifB : s.motifA;
    const idx = (bar % 2) * N + sx;
    const stp = motif[idx % motif.length];
    if (stp === null || stp === undefined) return;
    let len = 1;
    while (idx + len < motif.length && motif[idx + len] === null && len < 4) len++;
    const m = Y.oct + (s.root % 12) - 60 + degree(s.scale, stp + Math.floor(deg / 2));
    this.lead(Y.lead, mtof(m), t, st * len * 0.92);
  }

  // ---------------------------------------------------------------- voices
  private tone(dest: AudioNode, type: OscillatorType | "pulse", f: number, t: number, dur: number, vel: number, attack: number, drop = 0, cutoff = 0) {
    const c = this.ctx!;
    const o = c.createOscillator();
    if (type === "pulse" && this.pulse) o.setPeriodicWave(this.pulse); else o.type = type as OscillatorType;
    o.frequency.setValueAtTime(f, t);
    if (drop) o.frequency.exponentialRampToValueAtTime(f * drop, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.004 + attack);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vel * 0.3), t + Math.max(0.02, dur));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.06);
    if (cutoff) { const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = cutoff; o.connect(lp); lp.connect(g); } else o.connect(g);
    g.connect(dest);
    o.start(t); o.stop(t + dur + 0.1);
  }
  private partial(dest: AudioNode, f: number, t: number, dur: number, vel: number, type: OscillatorType = "sine") {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(vel, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  private lead(kind: Lead, f: number, t: number, dur: number) {
    const B = this.bus!.lead;
    switch (kind) {
      case "marimba": this.partial(B, f, t, 0.45, 0.6); this.partial(B, f * 4, t, 0.08, 0.18); break;
      case "kalimba": this.partial(B, f, t, 0.6, 0.55, "triangle"); this.partial(B, f * 2.76, t, 0.12, 0.12); break;
      case "steel": this.partial(B, f, t, 0.5, 0.45); this.partial(B, f * 2.756, t, 0.25, 0.14); this.partial(B, f * 5.4, t, 0.08, 0.06); break;
      case "bell": this.partial(B, f, t, Math.max(0.6, dur * 2), 0.45); this.partial(B, f * 3.01, t, 0.3, 0.12); break;
      case "pluck": this.tone(B, "square", f, t, Math.min(0.25, dur), 0.3, 0, 0, 1800); break;
      case "flute": this.tone(B, "sine", f, t, dur, 0.45, 0.05); this.tone(B, "sine", f * 1.004, t, dur, 0.12, 0.06); break;
      case "whistle": this.tone(B, "sine", f * 2, t, dur * 0.9, 0.32, 0.01); break;
      case "brass": this.tone(B, "sawtooth", f, t, dur, 0.32, 0.03, 0, 2000); break;
      case "organ": for (const [k, v] of [[1, 0.3], [2, 0.14], [4, 0.06]] as const) this.tone(B, "sine", f * k, t, dur, v, 0.01); break;
      case "synth": this.tone(B, "pulse", f, t, dur, 0.3, 0.01, 0, 3200); break;
    }
  }
  private bass(kind: Bass, f: number, t: number, dur: number) {
    const c = this.ctx!, B = this.bus!.bass;
    switch (kind) {
      case "fm": {
        const o = c.createOscillator(), m = c.createOscillator(), mg = c.createGain(), g = c.createGain();
        o.frequency.setValueAtTime(f, t); m.frequency.setValueAtTime(f * 2, t);
        mg.gain.setValueAtTime(f * 1.4, t); mg.gain.exponentialRampToValueAtTime(f * 0.1, t + dur);
        m.connect(mg); mg.connect(o.frequency);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.85, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);
        o.connect(g); g.connect(B); o.start(t); m.start(t); o.stop(t + dur + 0.1); m.stop(t + dur + 0.1);
        break;
      }
      case "slap": this.tone(B, "square", f, t, dur * 0.7, 0.5, 0, 0, 900); this.tone(B, "sine", f, t, dur, 0.5, 0); break;
      case "sub": this.tone(B, "sine", f, t, dur, 0.95, 0.01); break;
      case "tuba": this.tone(B, "sawtooth", f, t, dur, 0.45, 0.02, 0, 520); this.tone(B, "sine", f, t, dur, 0.4, 0.02); break;
      case "upright": this.tone(B, "triangle", f, t, dur, 0.9, 0); break;
    }
  }
  private pad(f: number, t: number, dur: number) {
    for (const d of [-0.006, 0.006]) this.tone(this.bus!.chord, "sawtooth", f * (1 + d), t, dur, 0.18, 0.3, 0, 1100);
  }
  private kick(t: number, v: number) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.13);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g); g.connect(this.bus!.drums); o.start(t); o.stop(t + 0.24);
  }
  private snare(t: number, v: number) {
    this.noiseHit(t, v, "bandpass", 2000, 0.16);
    this.tone(this.bus!.drums, "triangle", 185, t, 0.07, 0.3, 0, 0.5);
  }
  private noiseHit(t: number, v: number, type: BiquadFilterType, f: number, dur: number) {
    const c = this.ctx!, n = c.createBufferSource(); n.buffer = this.noise;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = 0.8;
    const g = c.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(fl); fl.connect(g); g.connect(this.bus!.drums); n.start(t, Math.random() * 0.5); n.stop(t + dur + 0.02);
  }
}

function degree(scale: number[], d: number) {
  const n = scale.length;
  const o = Math.floor(d / n), i = ((d % n) + n) % n;
  return o * 12 + scale[i];
}

function compose(spec: SongSpec): Song {
  const r = new Rng(spec.seed * 2654435761);
  const st = { ...S[spec.band] };
  let mode = spec.mode;
  if (spec.mood === "boss") mode = mode === "maj" || mode === "lyd" || mode === "mix" ? "min" : mode === "pent" ? "hmin" : mode;
  const scale = SCALE[mode];
  const minorish = mode === "min" || mode === "dor" || mode === "phr" || mode === "hmin";
  const progs = PROGS[minorish ? "minor" : "major"];
  const root = spec.root + r.pick([0, 2, -3, 5, -2]);
  const bpm = spec.bpm * (spec.mood === "boss" ? 1.12 : spec.mood === "title" ? 0.88 : 1) * (0.95 + r.next() * 0.1);
  if (spec.mood === "boss") { st.drums = ["k.kk..k.k.kk..k.", "....s.......s...", "h.h.h.h.h.h.h.h."]; st.steps = 16; st.lead = st.lead === "bell" || st.lead === "flute" ? "brass" : st.lead; }
  // sometimes borrow another band's lead, so stages in the same land sound different
  if (spec.mood === "play" && r.chance(0.3)) st.lead = r.pick<Lead>(["marimba", "kalimba", "steel", "bell", "pluck", "flute", "synth", "organ"]);
  const N = st.steps;
  return { spec, st, scale, root, spb: 60 / bpm, prog: r.pick(progs), progB: r.pick(progs), motifA: motif(r, 0, N), motifB: motif(r, 2, N), counter: motif(r, 4, N, true), bars: 16 };
}

/** a 2-bar melody: rhythm cells, chord-tone landings, a small range and a cadence */
function motif(r: Rng, shift: number, N: number, sparse = false): (number | null)[] {
  const cells = sparse ? [[1, 0, 0, 0], [0, 0, 1, 0], [1, 0, 0, 0]] : [[1, 0, 0, 0], [1, 0, 1, 0], [1, 1, 1, 0], [1, 0, 0, 1], [0, 0, 1, 0], [1, 1, 0, 1], [0, 1, 1, 0]];
  const out: (number | null)[] = [];
  let d = r.pick([0, 2, 4]) + shift;
  const beats = (N / 4) * 2;
  for (let beat = 0; beat < beats; beat++) {
    const cell = beat === beats - 1 ? [1, 0, 0, 0] : r.pick(cells);
    for (let k = 0; k < 4; k++) {
      if (!cell[k]) { out.push(null); continue; }
      if (k === 0 && beat % 2 === 0) d = r.pick([0, 2, 4, 7]) + shift;
      else d += r.pick([-2, -1, -1, 1, 1, 2, 3]);
      d = Math.max(-3, Math.min(9, d));
      out.push(beat === beats - 1 ? 0 : d);
    }
  }
  return out;
}
