// Runaway Toy Express's music: a toy western band played live through the site's sound engine (no music files).
// Plucked strings are real Karplus–Strong plucks (banjo, guitar, upright bass), the leads are synthesised (harmonica,
// fiddle, whistle, a music box, brass stabs), and the rhythm section is a train-shuffle brush beat with kicks,
// clip-clop woodblocks, cowbell, washboard and sleigh bells. Every region has its own feel — a dusty shuffle in the
// canyon, a gallop on the flats, boogie in the gulch, a waltz in the snow, a swamp stomp, a prairie march, a toy-room
// polka, a spaghetti-western showdown on the ember ridge, a music box in the crystal caves, a slow twang under the
// moon, a candy ragtime and a clockwork stomp — and every stage gets its own seeded tune, chords and key. The
// showdown plays hotter; the menu plays a gentle version.
import { audio } from "@/lib/audio";
import { isPhone } from "@/lib/perf";
import type { Region } from "./regions";

type Feel = Region["band"]["feel"];
export interface Tune { feel: Feel; bpm: number; root: number; seed: number; heat: 0 | 1 | 2 }

const MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10];
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
function rng(seed: number) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return (s >>> 8) / 16777216; }; }

interface FeelSpec {
  minor: boolean; beats: 3 | 4; swing: number;
  /** chord degrees per bar (8 bars): verse and chorus */
  progs: number[][];
  strum: "banjo" | "guitar" | "box" | "accordion" | "musicbox";
  lead: "harmonica" | "fiddle" | "whistle" | "musicbox" | "brass";
  lead2: "harmonica" | "fiddle" | "whistle" | "musicbox" | "brass";
  drums: "shuffle" | "gallop" | "waltz" | "march" | "polka" | "stomp" | "soft";
  bassWalk: boolean;
}
const SPEC: Record<Feel, FeelSpec> = {
  shuffle: { minor: false, beats: 4, swing: 0.17, progs: [[0, 0, 3, 0, 4, 3, 0, 4], [3, 3, 0, 0, 4, 4, 0, 4], [0, 5, 3, 4, 0, 5, 3, 4]], strum: "banjo", lead: "harmonica", lead2: "whistle", drums: "shuffle", bassWalk: false },
  gallop: { minor: false, beats: 4, swing: 0, progs: [[0, 0, 4, 4, 3, 3, 4, 0], [5, 5, 3, 3, 0, 0, 4, 4]], strum: "guitar", lead: "whistle", lead2: "harmonica", drums: "gallop", bassWalk: false },
  boogie: { minor: false, beats: 4, swing: 0.2, progs: [[0, 0, 0, 0, 3, 3, 0, 0], [4, 3, 0, 4, 0, 3, 0, 4]], strum: "banjo", lead: "harmonica", lead2: "fiddle", drums: "shuffle", bassWalk: true },
  waltz: { minor: false, beats: 3, swing: 0, progs: [[0, 3, 4, 0, 5, 3, 4, 0], [3, 0, 4, 5, 3, 0, 4, 4]], strum: "guitar", lead: "fiddle", lead2: "musicbox", drums: "waltz", bassWalk: false },
  swamp: { minor: true, beats: 4, swing: 0.22, progs: [[0, 0, 3, 0, 4, 3, 0, 0], [0, 6, 5, 4, 0, 6, 4, 4]], strum: "guitar", lead: "fiddle", lead2: "harmonica", drums: "stomp", bassWalk: true },
  march: { minor: false, beats: 4, swing: 0, progs: [[0, 4, 0, 4, 3, 0, 4, 0], [3, 3, 0, 0, 1, 4, 0, 4]], strum: "box", lead: "whistle", lead2: "brass", drums: "march", bassWalk: false },
  polka: { minor: false, beats: 4, swing: 0, progs: [[0, 4, 4, 0, 0, 4, 4, 0], [3, 0, 4, 0, 3, 0, 4, 0]], strum: "accordion", lead: "whistle", lead2: "musicbox", drums: "polka", bassWalk: false },
  spaghetti: { minor: true, beats: 4, swing: 0, progs: [[0, 0, 5, 5, 3, 3, 4, 4], [0, 6, 5, 4, 0, 6, 4, 4]], strum: "guitar", lead: "whistle", lead2: "brass", drums: "gallop", bassWalk: false },
  "music-box": { minor: false, beats: 3, swing: 0, progs: [[0, 5, 3, 4, 0, 5, 3, 4], [3, 4, 0, 5, 3, 4, 0, 0]], strum: "musicbox", lead: "musicbox", lead2: "whistle", drums: "soft", bassWalk: false },
  space: { minor: true, beats: 4, swing: 0.1, progs: [[0, 0, 5, 5, 3, 3, 4, 4], [5, 5, 3, 3, 0, 0, 4, 4]], strum: "guitar", lead: "whistle", lead2: "fiddle", drums: "soft", bassWalk: false },
  candy: { minor: false, beats: 4, swing: 0.12, progs: [[0, 5, 1, 4, 0, 5, 1, 4], [3, 0, 4, 0, 3, 0, 4, 4]], strum: "banjo", lead: "musicbox", lead2: "whistle", drums: "polka", bassWalk: true },
  steam: { minor: true, beats: 4, swing: 0, progs: [[0, 0, 6, 6, 5, 5, 4, 4], [0, 3, 4, 0, 0, 3, 4, 4]], strum: "banjo", lead: "brass", lead2: "harmonica", drums: "stomp", bassWalk: false },
};

export class ExpressMusic {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null; private rev: GainNode | null = null;
  private timer = 0; private next = 0; private step = 0; private spb = 0.45;
  private tune: Tune | null = null; private spec!: FeelSpec; private key = "";
  private melody: (number | null)[][] = []; private prog: number[] = []; private prog2: number[] = [];
  private ks = new Map<string, AudioBuffer>();
  private noise: AudioBuffer | null = null;
  playing = false;

  title() { this.play({ feel: "shuffle", bpm: 104, root: 55, seed: 4242, heat: 0 }); }
  play(t: Tune) {
    const key = `${t.feel}-${t.seed}-${t.heat}`;
    if (key === this.key && this.playing) return;
    this.stop(0.25);
    this.key = key; this.tune = t; this.spec = SPEC[t.feel] ?? SPEC.shuffle;
    const R = rng(t.seed * 7 + 1);
    this.spb = 60 / (t.bpm * (t.heat === 2 ? 1.06 : t.heat === 0 ? 0.92 : 1));
    this.prog = this.spec.progs[Math.floor(R() * this.spec.progs.length)];
    this.prog2 = this.spec.progs[Math.floor(R() * this.spec.progs.length)];
    // two seeded melodies (verse and chorus): per bar, notes on 8th-note steps, as scale steps above the chord root
    this.melody = [];
    for (let m = 0; m < 2; m++) {
      const per = this.spec.beats * 2, motif: (number | null)[] = [];
      for (let i = 0; i < per * 2; i++) {
        const strong = i % 2 === 0;
        motif.push(R() < (strong ? 0.82 : 0.38) ? (strong ? [0, 2, 4, 7, 4][Math.floor(R() * 5)] : [1, 2, 3, 5, 6, 4][Math.floor(R() * 6)]) : null);
      }
      motif[0] = m === 0 ? 4 : 7;
      this.melody.push(motif);
    }
    this.start();
  }
  private start() {
    const c = audio.ensure();
    if (!c) return;
    this.ctx = c;
    const dest = audio.musicOut; if (!dest) return;
    this.out = c.createGain(); this.out.gain.value = 0.0001; this.out.connect(dest);
    this.out.gain.setTargetAtTime(this.tune?.heat === 0 ? 0.55 : 0.7, c.currentTime + 0.05, 0.3);
    const ro = audio.reverbOut;
    this.rev = c.createGain(); this.rev.gain.value = isPhone() ? 0 : 0.22; this.out.connect(this.rev); if (ro) this.rev.connect(ro);
    if (!this.noise) { const n = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = n; }
    this.next = c.currentTime + 0.12; this.step = 0;
    this.playing = true;
    this.timer = window.setInterval(() => this.schedule(), isPhone() ? 50 : 25);
  }
  stop(fade = 0.4) {
    this.playing = false;
    clearInterval(this.timer);
    const o = this.out, c = this.ctx;
    if (o && c) { o.gain.setTargetAtTime(0.0001, c.currentTime, fade / 3); window.setTimeout(() => { try { o.disconnect(); } catch { /* gone */ } }, fade * 1000 + 300); }
    this.out = null; this.key = "";
  }
  pause() { const t = this.tune; this.stop(0.2); this.tune = t; }
  resume() { if (this.tune && !this.playing) { const t = this.tune; this.key = ""; this.play(t); } }
  dispose() { this.stop(0.2); this.ks.clear(); this.tune = null; }

  // ---------------------------------------------------------------- the score
  private schedule() {
    const c = this.ctx; if (!c || !this.playing || !this.tune) return;
    const ahead = isPhone() ? 0.9 : 0.5;
    while (this.next < c.currentTime + ahead) { this.sixteenth(this.step, this.next); this.step++; this.next += this.spb / 4; }
  }
  private chordAt(bar: number) {
    const sec = Math.floor(bar / 8) % 4; // verse, verse, chorus, chorus (32 bars)
    const p = sec < 2 ? this.prog : this.prog2;
    return p[bar % 8];
  }
  private scale() { return this.spec.minor ? MIN : MAJ; }
  private note(deg: number, oct = 0) { const sc = this.scale(); const o = Math.floor(deg / 7); return this.tune!.root + sc[((deg % 7) + 7) % 7] + 12 * (o + oct); }
  private sixteenth(i: number, t: number) {
    const sp = this.spec, heat = this.tune!.heat, beats = sp.beats;
    const per = beats * 4, bar = Math.floor(i / per), s = i % per, beat = Math.floor(s / 4), sub = s % 4;
    // swing the off 8ths
    const tt = t + (sub === 2 ? sp.swing * this.spb : 0);
    const ch = this.chordAt(bar), section = Math.floor(bar / 8) % 4, chorus = section >= 2;
    const root = this.note(ch, -1), third = this.note(ch + 2, -1), fifth = this.note(ch + 4, -1);
    // the bass: root on the downbeat, fifth on the backbeat (a walk in boogie and swamp)
    if (sub === 0) {
      if (sp.bassWalk) this.pluck("bass", this.note(ch + [0, 2, 4, 5][beat % 4], -2), tt, 0.55);
      else if (beats === 3) { if (beat === 0) this.pluck("bass", this.note(ch, -2), tt, 0.6); }
      else this.pluck("bass", beat % 2 === 0 ? this.note(ch, -2) : this.note(ch + 4, -3), tt, 0.55);
    }
    // the strum / chords: boom-chick (or oom-pah-pah in 3/4), rolls on the banjo
    const st = sp.strum;
    if (st === "banjo") { if (sub === 0 || sub === 2 || (heat > 0 && sub === 3 && beat % 2 === 1)) { const notes = [root + 12, third + 12, fifth + 12, root + 24]; this.pluck("banjo", notes[(s + bar) % 4], tt, 0.32); } }
    else if (st === "guitar") { if ((beats === 3 && sub === 0 && beat > 0) || (beats === 4 && sub === 2) || (heat === 2 && sub === 0 && beat % 2 === 1)) { for (let k = 0; k < 3; k++) this.pluck("guitar", [root + 12, third + 12, fifth + 12][k], tt + k * 0.012, 0.22); } }
    else if (st === "accordion" || st === "box") { if ((beats === 3 && sub === 0 && beat > 0) || (beats === 4 && sub === 0 && beat % 2 === 1)) this.reed([root + 12, third + 12, fifth + 12], tt, this.spb * 0.45, st === "box" ? 0.09 : 0.11); }
    else if (st === "musicbox") { if (sub % 2 === 0) this.tine([root + 24, third + 24, fifth + 24, third + 36][(s / 2 + bar) % 4], tt, 0.18); }
    // the lead: the seeded tune (verse / chorus), from intensity 1
    if (heat >= 1 || chorus) {
      if (sub % 2 === 0) {
        const motif = this.melody[chorus ? 1 : 0], k = ((bar % 2) * beats * 2 + beat * 2 + sub / 2) % motif.length, d = motif[k];
        if (d !== null && !(heat === 0 && sub === 2)) {
          const m = this.note(ch + d, chorus ? 1 : 0) + 12;
          const v = chorus ? sp.lead2 : sp.lead;
          this.lead(v, m, tt, this.spb * (motif[(k + 1) % motif.length] === null ? 0.9 : 0.45), heat === 0 ? 0.6 : 1);
        }
      }
    }
    // the rhythm
    this.drums(sp.drums, beat, sub, bar, tt, heat);
    // a train whistle at the top of every chorus
    if (heat >= 1 && bar % 16 === 15 && s === per - 4) this.whistleCall(t + this.spb);
  }
  private drums(kind: FeelSpec["drums"], beat: number, sub: number, bar: number, t: number, heat: number) {
    const hot = heat === 2, lv = heat === 0 ? 0.55 : 1;
    switch (kind) {
      case "shuffle": // the train beat: brushes on every 16th with accents, kick 1 & 3
        this.brush(t, (sub === 0 ? 0.5 : sub === 2 ? 0.34 : 0.16) * lv);
        if (sub === 0 && beat % 2 === 0) this.kick(t, 0.8 * lv);
        if (sub === 0 && beat % 2 === 1 && heat > 0) this.snare(t, 0.4);
        if (hot && sub === 2) this.cowbell(t, 0.12);
        break;
      case "gallop": // da-da-dum clip-clop
        if (sub === 0 || sub === 2 || sub === 3) this.block(t, sub === 0 ? 0.5 * lv : 0.3 * lv, sub === 0 ? 900 : 700);
        if (sub === 0 && beat % 2 === 0) this.kick(t, 0.75 * lv);
        if (heat > 0 && sub === 0 && beat % 2 === 1) this.snare(t, 0.35);
        if (hot && sub === 1) this.brush(t, 0.2);
        break;
      case "waltz":
        if (sub === 0) { if (beat === 0) this.kick(t, 0.6 * lv); else this.brush(t, 0.35 * lv); }
        if (sub === 2 && heat > 0) this.bells(t, 0.15);
        break;
      case "march":
        if (sub === 0) this.kick(t, beat % 2 === 0 ? 0.8 * lv : 0.4 * lv);
        if (heat > 0 && (sub === 0 && beat % 2 === 1)) this.snare(t, 0.5);
        if (heat > 0 && bar % 4 === 3 && beat === 3) this.snare(t + (sub * this.spb) / 4, 0.25);
        if (sub === 2) this.brush(t, 0.18 * lv);
        break;
      case "polka":
        if (sub === 0) { if (beat % 2 === 0) this.kick(t, 0.7 * lv); else this.snare(t, heat > 0 ? 0.4 : 0.2); }
        if (sub === 2) this.brush(t, 0.22 * lv);
        if (heat > 0 && sub === 2 && beat === 3) this.cowbell(t, 0.1);
        break;
      case "stomp":
        if (sub === 0 && (beat === 0 || beat === 2)) this.kick(t, 0.85 * lv);
        if (sub === 0 && (beat === 1 || beat === 3)) { this.snare(t, 0.35 * lv); this.washboard(t, 0.2 * lv); }
        if (sub === 2) this.washboard(t, 0.12 * lv);
        if (hot && sub === 3) this.block(t, 0.2, 1200);
        break;
      case "soft":
        if (sub === 0 && beat === 0) this.kick(t, 0.45 * lv);
        if (sub === 2 && heat > 0) this.bells(t, 0.08);
        if (sub === 0 && beat === 2 && heat > 0) this.brush(t, 0.2);
        break;
    }
  }

  // ---------------------------------------------------------------- voices
  private env(g: GainNode, t: number, a: number, peak: number, dec: number) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
  /** a Karplus–Strong pluck, rendered once per pitch and instrument */
  private pluck(kind: "banjo" | "guitar" | "bass", m: number, t: number, vol: number) {
    const c = this.ctx!, key = `${kind}${m}`;
    let buf = this.ks.get(key);
    if (!buf) {
      const sr = c.sampleRate, f = mtof(m), dur = kind === "bass" ? 1.1 : kind === "banjo" ? 0.7 : 1.0;
      buf = c.createBuffer(1, Math.floor(sr * dur), sr);
      const d = buf.getChannelData(0), N = Math.max(2, Math.round(sr / f)), line = new Float32Array(N);
      for (let i = 0; i < N; i++) line[i] = (Math.random() * 2 - 1) * (kind === "bass" ? 0.6 : 1);
      const damp = kind === "banjo" ? 0.996 : kind === "bass" ? 0.994 : 0.997, blend = kind === "banjo" ? 0.35 : 0.5;
      let idx = 0, prev = 0;
      for (let i = 0; i < d.length; i++) {
        const cur = line[idx], nxt = line[(idx + 1) % N];
        const v = damp * (blend * cur + (1 - blend) * nxt);
        d[i] = cur; line[idx] = kind === "banjo" ? v * 0.6 + prev * 0.4 * 0.999 : v; prev = cur; idx = (idx + 1) % N;
      }
      if (this.ks.size > 90) this.ks.clear();
      this.ks.set(key, buf);
    }
    const src = c.createBufferSource(); src.buffer = buf;
    const g = c.createGain(); g.gain.value = vol * (kind === "bass" ? 0.9 : 0.5);
    let node: AudioNode = src;
    if (kind === "bass") { const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 600; src.connect(lp); node = lp; }
    if (kind === "banjo") { const hp = c.createBiquadFilter(); hp.type = "peaking"; hp.frequency.value = 2400; hp.gain.value = 6; src.connect(hp); node = hp; }
    node.connect(g); g.connect(this.out!);
    src.start(t); src.stop(t + buf.duration);
  }
  private lead(kind: FeelSpec["lead"], m: number, t: number, dur: number, vol: number) {
    const c = this.ctx!, f = mtof(m), g = c.createGain(), out = this.out!;
    if (kind === "musicbox") { this.tine(m, t, 0.28 * vol); return; }
    const o1 = c.createOscillator(), o2 = c.createOscillator();
    const lfo = c.createOscillator(), lg = c.createGain();
    lfo.frequency.value = kind === "fiddle" ? 5.6 : 6.2; lg.gain.value = f * (kind === "whistle" ? 0.012 : 0.008);
    lfo.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency);
    const filt = c.createBiquadFilter();
    if (kind === "harmonica") { o1.type = "sawtooth"; o2.type = "square"; o2.detune.value = 8; filt.type = "bandpass"; filt.frequency.value = 1700; filt.Q.value = 1.1; }
    else if (kind === "fiddle") { o1.type = "sawtooth"; o2.type = "sawtooth"; o2.detune.value = -6; filt.type = "lowpass"; filt.frequency.value = 3200; filt.Q.value = 2; }
    else if (kind === "brass") { o1.type = "sawtooth"; o2.type = "sawtooth"; o2.detune.value = 5; filt.type = "lowpass"; filt.frequency.setValueAtTime(600, t); filt.frequency.linearRampToValueAtTime(2600, t + 0.05); filt.frequency.exponentialRampToValueAtTime(1200, t + dur); }
    else { o1.type = "sine"; o2.type = "triangle"; o2.frequency.value = f * 2; filt.type = "lowpass"; filt.frequency.value = 5000; }
    o1.frequency.value = f; if (kind !== "whistle") o2.frequency.value = f;
    if (kind === "whistle") { o2.frequency.value = f * 2; }
    o1.connect(filt); o2.connect(filt); filt.connect(g); g.connect(out);
    const peak = (kind === "whistle" ? 0.09 : kind === "brass" ? 0.07 : 0.06) * vol;
    const a = kind === "fiddle" ? 0.06 : kind === "harmonica" ? 0.03 : 0.015;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak * 0.85, t + Math.max(a, dur - 0.06)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.12);
    for (const o of [o1, o2, lfo]) { o.start(t); o.stop(t + dur + 0.15); }
  }
  private reed(ms: number[], t: number, dur: number, vol: number) {
    const c = this.ctx!, g = c.createGain(), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2400;
    for (const m of ms) { const o = c.createOscillator(); o.type = "square"; o.frequency.value = mtof(m); o.detune.value = (Math.random() - 0.5) * 10; o.connect(lp); o.start(t); o.stop(t + dur + 0.08); }
    lp.connect(g); g.connect(this.out!);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.06);
  }
  private tine(m: number, t: number, vol: number) {
    const c = this.ctx!, f = mtof(m), g = c.createGain(), o = c.createOscillator(), o2 = c.createOscillator();
    o.type = "sine"; o.frequency.value = f; o2.type = "sine"; o2.frequency.value = f * 4.2;
    const g2 = c.createGain(); g2.gain.value = 0.25;
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(this.out!);
    this.env(g, t, 0.003, vol * 0.4, 0.9);
    o.start(t); o2.start(t); o.stop(t + 1); o2.stop(t + 0.4);
  }
  private noiseHit(t: number, vol: number, type: BiquadFilterType, f: number, q: number, dur: number) {
    const c = this.ctx!, s = c.createBufferSource(); s.buffer = this.noise;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = c.createGain(); s.connect(fl); fl.connect(g); g.connect(this.out!);
    this.env(g, t, 0.002, vol, dur);
    s.start(t, Math.random() * 0.3); s.stop(t + dur + 0.05);
  }
  private brush(t: number, v: number) { this.noiseHit(t, v * 0.22, "bandpass", 3800, 0.8, 0.07); }
  private snare(t: number, v: number) { this.noiseHit(t, v * 0.3, "bandpass", 2000, 0.7, 0.14); const c = this.ctx!, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.08); o.connect(g); g.connect(this.out!); this.env(g, t, 0.002, v * 0.12, 0.08); o.start(t); o.stop(t + 0.12); }
  private washboard(t: number, v: number) { for (let k = 0; k < 3; k++) this.noiseHit(t + k * 0.012, v * 0.12, "highpass", 5000, 1, 0.02); }
  private kick(t: number, v: number) { const c = this.ctx!, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14); o.connect(g); g.connect(this.out!); this.env(g, t, 0.003, v * 0.55, 0.22); o.start(t); o.stop(t + 0.3); }
  private block(t: number, v: number, f: number) { const c = this.ctx!, o = c.createOscillator(), g = c.createGain(), bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = f; bp.Q.value = 6; o.type = "square"; o.frequency.value = f; o.connect(bp); bp.connect(g); g.connect(this.out!); this.env(g, t, 0.001, v * 0.18, 0.05); o.start(t); o.stop(t + 0.08); }
  private cowbell(t: number, v: number) { const c = this.ctx!, g = c.createGain(), bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 800; bp.Q.value = 3; for (const f of [540, 800]) { const o = c.createOscillator(); o.type = "square"; o.frequency.value = f; o.connect(bp); o.start(t); o.stop(t + 0.3); } bp.connect(g); g.connect(this.out!); this.env(g, t, 0.001, v * 0.3, 0.25); }
  private bells(t: number, v: number) { for (let k = 0; k < 3; k++) this.noiseHit(t + k * 0.03, v * 0.2, "bandpass", 7000 + k * 900, 4, 0.12); }
  private whistleCall(t: number) {
    const c = this.ctx!, g = c.createGain(); g.connect(this.out!);
    for (const f of [523, 659, 784]) { const o = c.createOscillator(); o.type = "triangle"; o.frequency.setValueAtTime(f * 0.97, t); o.frequency.linearRampToValueAtTime(f, t + 0.15); o.connect(g); o.start(t); o.stop(t + 1.1); }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05, t + 0.12); g.gain.setValueAtTime(0.05, t + 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.05);
    this.noiseHit(t, 0.03, "bandpass", 2500, 1, 0.9);
  }
}
