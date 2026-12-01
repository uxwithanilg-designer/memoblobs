// Skybrawl Aces' music: a band played live through the site's sound engine (no music files), a different one for each
// sky — a fiddle-and-whistle jig over the meadow isles, twangy surf guitar on the lagoon, a whistled frontier tune with
// clip-clop in the canyon, horns and choir in the fjords, a brass anthem in the highlands, plucked strings and big
// drums in the blossom valley, an oud and a hand drum over the dunes, power chords on the volcano, glassy bells on the
// glacier, a pulsing storm score, synthwave under the lanterns and a waltz in the cloud kingdom. Every stage and every
// round gets its own seeded melody, chords and key; boss fights play hotter and heavier; the hangar gets a calm version.
import { audio } from "@/lib/audio";
import { isPhone } from "@/lib/perf";
import type { Style } from "./skies";

export interface Tune { style: Style; bpm: number; root: number; seed: number; heat: 0 | 1 | 2 }
const SCALES: Record<string, number[]> = {
  maj: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 10], dor: [0, 2, 3, 5, 7, 9, 10], mix: [0, 2, 4, 5, 7, 9, 10], lyd: [0, 2, 4, 6, 7, 9, 11],
  phd: [0, 1, 4, 5, 7, 8, 10], pmin: [0, 3, 5, 7, 10, 12, 15], pmaj: [0, 2, 4, 7, 9, 12, 14], hmin: [0, 2, 3, 5, 7, 8, 11],
};
type Lead = "fiddle" | "whistle" | "pluck" | "horn" | "brass" | "koto" | "flute" | "oud" | "lead" | "bell" | "square" | "celesta";
type Kit = "bodhran" | "surf" | "clip" | "toms" | "march" | "taiko" | "darbuka" | "rock" | "soft" | "storm" | "four" | "waltz";
interface Def { scale: string; steps: 12 | 16; swing: number; lead: Lead; lead2: Lead; bass: "pluck" | "sub" | "boom" | "drone" | "pulse"; pad: "strings" | "organ" | "choir" | "synth" | "none"; kit: Kit; arp?: boolean; trem?: boolean; strum?: boolean; power?: boolean }
const DEF: Record<Style, Def> = {
  jig: { scale: "mix", steps: 12, swing: 0, lead: "fiddle", lead2: "whistle", bass: "pluck", pad: "organ", kit: "bodhran" },
  surf: { scale: "min", steps: 16, swing: 0, lead: "pluck", lead2: "bell", bass: "pluck", pad: "organ", kit: "surf", trem: true },
  western: { scale: "dor", steps: 16, swing: 0.3, lead: "whistle", lead2: "pluck", bass: "boom", pad: "none", kit: "clip", strum: true },
  nordic: { scale: "min", steps: 16, swing: 0, lead: "horn", lead2: "fiddle", bass: "drone", pad: "choir", kit: "toms" },
  anthem: { scale: "maj", steps: 16, swing: 0, lead: "brass", lead2: "horn", bass: "sub", pad: "strings", kit: "march" },
  koto: { scale: "pmin", steps: 16, swing: 0, lead: "koto", lead2: "flute", bass: "sub", pad: "strings", kit: "taiko" },
  desert: { scale: "phd", steps: 16, swing: 0.15, lead: "oud", lead2: "flute", bass: "drone", pad: "strings", kit: "darbuka" },
  rock: { scale: "min", steps: 16, swing: 0, lead: "lead", lead2: "brass", bass: "pulse", pad: "none", kit: "rock", power: true },
  crystal: { scale: "lyd", steps: 16, swing: 0, lead: "bell", lead2: "celesta", bass: "sub", pad: "synth", kit: "soft", arp: true },
  storm: { scale: "phd", steps: 16, swing: 0, lead: "horn", lead2: "square", bass: "pulse", pad: "choir", kit: "storm" },
  synth: { scale: "min", steps: 16, swing: 0, lead: "square", lead2: "lead", bass: "pulse", pad: "synth", kit: "four", arp: true },
  waltz: { scale: "maj", steps: 12, swing: 0, lead: "celesta", lead2: "fiddle", bass: "boom", pad: "strings", kit: "waltz" },
};
const PROGS: Record<string, number[][]> = {
  bright: [[0, 4, 5, 3], [0, 3, 4, 4], [5, 3, 0, 4], [0, 5, 3, 4], [0, 3, 0, 4]],
  dark: [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 6], [0, 5, 3, 4], [0, 1, 0, 6]],
};
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
function rng(seed: number) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return (s >>> 8) / 16777216; }; }

export class BrawlMusic {
  private ctx: AudioContext | null = null; private out: GainNode | null = null; private rev: GainNode | null = null;
  private timer = 0; private next = 0; private step = 0; private sps = 0.12;
  private tune: Tune | null = null; private key = ""; private def: Def = DEF.jig; private sc: number[] = SCALES.maj;
  private prog: number[] = []; private prog2: number[] = []; private theme: (number | null)[] = []; private theme2: (number | null)[] = [];
  private noise: AudioBuffer | null = null; private dist: WaveShaperNode | null = null; private lite = false;
  playing = false;

  hangar(style: Style = "jig") { this.play({ style, bpm: 112, root: 60, seed: 777, heat: 0 }); }
  play(t: Tune) {
    const key = `${t.style}-${t.seed}-${t.heat}`;
    if (key === this.key && this.playing) return;
    this.stop(0.6);
    this.key = key; this.tune = t; this.def = DEF[t.style];
    this.sc = SCALES[t.heat === 2 && (this.def.scale === "maj" || this.def.scale === "mix" || this.def.scale === "lyd") ? "dor" : this.def.scale];
    const R = rng(t.seed * 13 + 5);
    const P = PROGS[this.sc === SCALES.maj || this.sc === SCALES.mix || this.sc === SCALES.lyd || this.sc === SCALES.pmaj ? "bright" : "dark"];
    this.prog = P[Math.floor(R() * P.length)]; this.prog2 = P[Math.floor(R() * P.length)];
    const bpm = t.bpm * (t.heat === 2 ? 1.06 : t.heat === 0 ? 0.88 : 1);
    // a "step" is a 16th (in 4/4) or an eighth-note triplet (in 6/8 and the waltz)
    this.sps = this.def.steps === 12 ? 60 / bpm / 3 : 60 / bpm / 4;
    const n = this.def.steps * 2;
    const mk = (busy: number) => { const m: (number | null)[] = []; for (let i = 0; i < n; i++) { const strong = i % (this.def.steps === 12 ? 3 : 4) === 0; m.push(R() < (strong ? 0.85 : busy) ? (strong ? [0, 2, 4, 7][Math.floor(R() * 4)] : [1, 2, 3, 4, 5, 6][Math.floor(R() * 6)]) : null); } m[0] = 4; return m; };
    const busy = this.def.lead === "fiddle" || this.def.lead === "pluck" || this.def.lead === "oud" || this.def.lead === "koto" ? 0.55 : 0.3;
    this.theme = mk(busy); this.theme2 = mk(busy * 0.8); this.theme2[0] = 7;
    this.start();
  }
  private start() {
    const c = audio.ensure(); if (!c) return; this.ctx = c;
    const dest = audio.musicOut; if (!dest) return;
    this.lite = isPhone();
    this.out = c.createGain(); this.out.gain.value = 0.0001; this.out.connect(dest);
    this.out.gain.setTargetAtTime(this.tune?.heat === 0 ? 0.5 : 0.68, c.currentTime + 0.05, 0.4);
    const ro = audio.reverbOut; this.rev = c.createGain(); this.rev.gain.value = this.lite ? 0 : 0.28; this.out.connect(this.rev); if (ro) this.rev.connect(ro);
    if (!this.noise) { const nb = c.createBuffer(1, c.sampleRate, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = nb; }
    if (this.def.power && !this.dist) { const ws = c.createWaveShaper(), cu = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; cu[i] = Math.tanh(x * 3.2); } ws.curve = cu; this.dist = ws; }
    if (this.dist) { try { this.dist.disconnect(); } catch { /* not connected */ } this.dist.connect(this.out); }
    this.next = c.currentTime + 0.12; this.step = 0; this.playing = true;
    this.timer = window.setInterval(() => this.schedule(), this.lite ? 50 : 25);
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
    const ahead = this.lite ? 0.9 : 0.5;
    while (this.next < c.currentTime + ahead) {
      const sw = this.def.swing && this.step % 2 === 1 ? this.sps * this.def.swing : 0;
      this.tick(this.step, this.next + sw); this.step++; this.next += this.sps;
    }
  }
  private note(deg: number, oct = 0) { const sc = this.sc, L = sc.length, o = Math.floor(deg / L); return this.tune!.root + sc[((deg % L) + L) % L] + 12 * (o + oct); }
  private tick(i: number, t: number) {
    const T = this.tune!, D = this.def, heat = T.heat, N = D.steps;
    const bar = Math.floor(i / N), s = i % N, beatLen = N === 12 ? 3 : 4, beat = Math.floor(s / beatLen), sub = s % beatLen;
    const section = Math.floor(bar / 8) % 4, chorus = section >= 2;
    const ch = (chorus ? this.prog2 : this.prog)[bar % 4];
    const root = this.note(ch, -1), third = this.note(ch + 2, -1), fifth = this.note(ch + 4, -1);
    const sp = this.sps;
    // ---- pad
    if (s === 0 && D.pad !== "none") this.pad([root + 12, third + 12, fifth + 12], t, sp * N * 0.98, heat === 0 ? 0.022 : 0.03, D.pad);
    // ---- bass
    if (D.bass === "drone") { if (s === 0) this.bassNote(root - 12, t, sp * N, 0.06, "sub"); }
    else if (D.bass === "pulse") { if (heat > 0 && sub % 2 === 0) this.bassNote(s % 8 === 4 ? root : root - 12, t, sp * 1.6, 0.06, "pluck"); else if (heat === 0 && s === 0) this.bassNote(root - 12, t, sp * N * 0.5, 0.05, "sub"); }
    else if (D.bass === "boom") { if (sub === 0) this.bassNote(beat % 2 === 0 || N === 12 ? (beat === 0 ? root - 12 : fifth - 12) : fifth - 12, t, sp * 2, 0.07, "pluck"); }
    else if (D.bass === "sub") { if (s === 0 || (heat > 0 && s === N / 2)) this.bassNote(root - 12, t, sp * N * 0.45, 0.07, "sub"); }
    else if (sub === 0 || (heat > 0 && sub === 2 && N === 16)) this.bassNote(beat % 2 === 0 ? root - 12 : fifth - 12, t, sp * 1.8, 0.065, "pluck");
    // ---- rhythm parts: strummed chords, tremolo guitar, arpeggios, power chords, the waltz's "pah-pah"
    if (D.strum && heat > 0 && (s === beatLen || s === beatLen * 3) && N === 16) for (let k = 0; k < 3; k++) this.voice("pluck", [root + 12, third + 12, fifth + 12][k], t + k * 0.012, sp * 2, 0.025);
    if (D.trem && heat > 0 && bar % 2 === 1 && sub % 2 === 0) this.voice("pluck", this.note(ch + [0, 2, 4, 2][(s / 2) % 4], 1), t, sp * 0.9, 0.018);
    if (D.arp && sub % 2 === 0) this.voice(D.kit === "soft" ? "bell" : "square", [root + 24, third + 24, fifth + 24, third + 36][(s / 2) % 4], t, sp * 1.4, heat === 0 ? 0.012 : 0.02);
    if (D.power && heat > 0 && (s === 0 || s === 6 || s === 10)) this.power([root, fifth, root + 12], t, sp * (s === 0 ? 5 : 3), 0.04);
    if (D.kit === "waltz" && (beat === 1 || beat === 2) && sub === 0) for (const m of [third + 12, fifth + 12]) this.voice("pluck", m, t, sp * 1.5, 0.02);
    // ---- the melody (from the first round on; a gentle line in the hangar), the chorus an octave up on the second voice
    const th = chorus ? this.theme2 : this.theme, k = ((bar % 2) * N + s) % (N * 2), d = th[k];
    const every = D.lead === "fiddle" || D.lead === "pluck" || D.lead === "oud" || D.lead === "koto" ? 1 : 2;
    if (k % every === 0 && d !== null && (heat > 0 || (bar % 2 === 0 && s % 4 === 0))) {
      const len = th[(k + every) % (N * 2)] === null ? sp * every * 1.9 : sp * every * 0.95;
      this.voice(chorus ? D.lead2 : D.lead, this.note(ch + d, chorus ? 1 : 0) + 12, t, len, heat === 0 ? 0.03 : chorus ? 0.05 : 0.045);
    }
    // ---- boss stabs
    if (heat === 2 && (s === N - 2 || s === N / 2 - 2) && bar % 2 === 1) this.voice("brass", root + 12, t, sp * 1.2, 0.05);
    // ---- drums
    this.drums(D.kit, s, beat, sub, bar, t, heat);
  }
  private drums(kit: Kit, s: number, beat: number, sub: number, bar: number, t: number, heat: 0 | 1 | 2) {
    const hot = heat === 2;
    if (heat === 0) { if (s === 0 && bar % 2 === 0) this.kick(t, 0.3); return; }
    switch (kit) {
      case "bodhran": if (s % 3 === 0) this.tom(s % 6 === 0 ? 90 : 130, t, s % 6 === 0 ? 0.5 : 0.25); if (s % 3 === 2 && hot) this.hit(t, 0.05, "highpass", 6000, 0.04); if (s === 0 && bar % 4 === 0) this.cym(t, 0.08); break;
      case "surf": if (s === 0 || s === 8 || (hot && s === 10)) this.kick(t, 0.6); if (s === 4 || s === 12) this.snare(t, 0.4); if (sub % 2 === 0) this.hat(t, 0.06); if (s % 4 === 2) this.tamb(t, 0.05); break;
      case "clip": if (sub === 0) this.wood(beat % 2 === 0 ? 700 : 520, t, 0.28); if (sub === 2) this.wood(600, t, 0.14); if (sub % 2 === 1) this.hit(t, 0.04, "highpass", 5000, 0.05); if (s === 0) this.kick(t, 0.35); break;
      case "toms": if (s === 0 || s === 10) this.tom(70, t, 0.6); if (s === 4 || s === 12) this.tom(110, t, 0.35); if (hot && sub === 2) this.tom(150, t, 0.2); if (s === 0 && bar % 4 === 0) this.cym(t, 0.1); break;
      case "march": if (sub === 0 && (beat === 0 || beat === 2)) this.kick(t, 0.5); this.snare(t, sub === 0 ? 0.3 : 0.08); if (s === 0 && bar % 2 === 0) this.timp(this.note(this.prog[bar % 4], -2), t, 0.35); if (s === 0 && bar % 4 === 0) this.cym(t, 0.12); break;
      case "taiko": if (s === 0 || s === 6 || (hot && s === 11)) this.tom(60, t, 0.75); if (s === 8 || s === 12) this.tom(95, t, 0.35); if (sub === 2) this.wood(1100, t, 0.08); break;
      case "darbuka": if (s === 0 || s === 7) this.tom(80, t, 0.5); if (s === 4 || s === 10 || s === 12 || s === 14) this.hit(t, 0.22, "bandpass", 2600, 0.06); if (sub % 2 === 1) this.hit(t, 0.06, "highpass", 6000, 0.03); break;
      case "rock": if (s === 0 || s === 8 || s === 10 || (hot && s === 3)) this.kick(t, 0.7); if (s === 4 || s === 12) this.snare(t, 0.5); if (sub % 2 === 0) this.hat(t, 0.08); if (s === 0 && bar % 4 === 0) this.cym(t, 0.14); break;
      case "soft": if (s === 0 || s === 10) this.kick(t, 0.35); if (s === 8) this.hit(t, 0.12, "bandpass", 3000, 0.08); if (sub === 2) this.hat(t, 0.03); break;
      case "storm": if (sub === 0) this.kick(t, beat === 0 ? 0.7 : 0.4); if (s === 4 || s === 12) this.metal(t, 0.12); if (sub % 2 === 1) this.hat(t, 0.05); if (hot && s % 2 === 0) this.tom(120 + s * 4, t, 0.15); break;
      case "four": if (sub === 0) this.kick(t, 0.7); if (s === 4 || s === 12) this.clap(t, 0.35); if (sub === 2) this.hat(t, 0.09); if (hot && sub === 3) this.hat(t, 0.04); break;
      case "waltz": if (s === 0) this.kick(t, 0.4); if ((beat === 1 || beat === 2) && sub === 0) this.hit(t, 0.08, "highpass", 5000, 0.06); if (s === 0 && bar % 4 === 0) this.cym(t, 0.06); break;
    }
    if (bar % 8 === 7 && s >= (this.def.steps === 12 ? 9 : 12)) this.snare(t, 0.18);
  }

  // ---------------------------------------------------------------- voices
  private env(g: GainNode, t: number, a: number, peak: number, dur: number, rel = 0.1) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + Math.max(a, dur)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel); }
  private osc(type: OscillatorType, f: number, t: number, end: number, to: AudioNode, det = 0) { const o = this.ctx!.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(to); o.start(t); o.stop(end); return o; }
  private voice(kind: Lead, m: number, t: number, dur: number, vol: number) {
    const c = this.ctx!, g = c.createGain(), f = mtof(m);
    g.connect(this.out!);
    switch (kind) {
      case "fiddle": case "horn": case "brass": case "lead": {
        const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = kind === "horn" ? 1300 : kind === "lead" ? 2600 : kind === "brass" ? 2000 : 3200; lp.Q.value = kind === "fiddle" ? 2 : 1; lp.connect(g);
        const o = this.osc("sawtooth", f, t, t + dur + 0.25, lp, kind === "lead" ? 6 : 0);
        if (!this.lite && kind !== "fiddle") this.osc(kind === "horn" ? "triangle" : "sawtooth", f * (kind === "horn" ? 0.5 : 1), t, t + dur + 0.25, lp, -6);
        const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = kind === "fiddle" ? 6 : 5; lg.gain.value = f * (kind === "fiddle" ? 0.008 : 0.005); lfo.connect(lg); lg.connect(o.frequency); lfo.start(t + 0.08); lfo.stop(t + dur + 0.25);
        if (kind === "lead" && this.dist) { g.disconnect(); g.connect(this.dist); }
        this.env(g, t, kind === "fiddle" ? 0.03 : 0.05, vol, dur, 0.15); break;
      }
      case "whistle": case "flute": {
        const o = this.osc(kind === "whistle" ? "sine" : "triangle", f, t, t + dur + 0.2, g);
        const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 5.5; lg.gain.value = f * 0.006; lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + dur + 0.2);
        if (kind === "flute" && !this.lite) this.hit(t, vol * 0.4, "bandpass", f * 2, Math.min(0.12, dur));
        this.env(g, t, 0.04, vol * 1.3, dur, 0.1); break;
      }
      case "pluck": case "koto": case "oud": {
        const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = kind === "koto" ? 4 : 2; lp.connect(g);
        lp.frequency.setValueAtTime(kind === "oud" ? 2400 : 4200, t); lp.frequency.exponentialRampToValueAtTime(kind === "koto" ? 500 : 700, t + Math.min(0.5, dur + 0.1));
        this.osc(kind === "koto" ? "triangle" : "sawtooth", f, t, t + dur + 0.4, lp); if (!this.lite) this.osc("square", f * 2, t, t + 0.2, lp, 4);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * 1.2, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.35); break;
      }
      case "bell": case "celesta": {
        this.osc("sine", f, t, t + 1.4, g); if (!this.lite) { const g2 = c.createGain(); g2.gain.value = 0.35; g2.connect(g); this.osc("sine", f * (kind === "bell" ? 2.76 : 3), t, t + 0.5, g2); }
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * 1.4, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + (kind === "bell" ? 1.3 : 0.7)); break;
      }
      case "square": {
        const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2400; lp.connect(g);
        this.osc("square", f, t, t + dur + 0.1, lp); this.env(g, t, 0.005, vol, dur * 0.8, 0.06); break;
      }
    }
  }
  private pad(ms: number[], t: number, dur: number, vol: number, kind: Def["pad"]) {
    const c = this.ctx!, g = c.createGain(), f = c.createBiquadFilter();
    f.type = kind === "choir" ? "bandpass" : "lowpass"; f.frequency.value = kind === "choir" ? 900 : kind === "organ" ? 2400 : kind === "synth" ? 1400 : 1100; f.Q.value = kind === "choir" ? 0.7 : 0.8;
    f.connect(g); g.connect(this.out!);
    const voices = this.lite ? ms.slice(0, 2) : ms;
    for (const m of voices) {
      if (kind === "organ") { this.osc("sine", mtof(m), t, t + dur + 0.4, f); this.osc("sine", mtof(m) * 2, t, t + dur + 0.4, f); }
      else this.osc(kind === "choir" ? "triangle" : "sawtooth", mtof(m), t, t + dur + 0.5, f, kind === "synth" ? 8 : -6);
    }
    this.env(g, t, kind === "organ" ? 0.05 : dur * 0.25, vol, dur, 0.4);
  }
  private power(ms: number[], t: number, dur: number, vol: number) {
    const c = this.ctx!, g = c.createGain(); g.connect(this.dist ?? this.out!);
    for (const m of ms) this.osc("sawtooth", mtof(m), t, t + dur + 0.1, g, 5);
    this.env(g, t, 0.01, vol, dur, 0.08);
  }
  private bassNote(m: number, t: number, dur: number, vol: number, kind: "pluck" | "sub") {
    const c = this.ctx!, g = c.createGain(); g.connect(this.out!);
    if (kind === "sub") { this.osc("sine", mtof(m), t, t + dur + 0.2, g); this.osc("triangle", mtof(m), t, t + dur + 0.2, g); this.env(g, t, 0.02, vol, dur, 0.15); }
    else { const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(1200, t); lp.frequency.exponentialRampToValueAtTime(220, t + 0.25); lp.connect(g); this.osc("sawtooth", mtof(m), t, t + dur + 0.2, lp); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * 1.3, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.15); }
  }
  private hit(t: number, vol: number, type: BiquadFilterType, f: number, dur: number) {
    const c = this.ctx!, s = c.createBufferSource(); s.buffer = this.noise;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = 0.8;
    const g = c.createGain(); s.connect(fl); fl.connect(g); g.connect(this.out!);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  private thump(f0: number, f1: number, t: number, vol: number, dur: number) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.6); o.connect(g); g.connect(this.out!);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.start(t); o.stop(t + dur + 0.05);
  }
  private kick(t: number, v: number) { this.thump(120, 45, t, v * 0.55, 0.32); }
  private tom(f: number, t: number, v: number) { this.thump(f * 1.6, f, t, v * 0.45, 0.4); if (!this.lite) this.hit(t, v * 0.05, "lowpass", 700, 0.08); }
  private snare(t: number, v: number) { this.hit(t, v * 0.25, "bandpass", 1900, 0.15); this.thump(240, 170, t, v * 0.12, 0.08); }
  private clap(t: number, v: number) { for (let k = 0; k < 3; k++) this.hit(t + k * 0.011, v * 0.18, "bandpass", 1500, 0.09); }
  private hat(t: number, v: number) { this.hit(t, v, "highpass", 7500, 0.045); }
  private tamb(t: number, v: number) { this.hit(t, v, "highpass", 9000, 0.12); }
  private cym(t: number, v: number) { this.hit(t, v, "highpass", 5200, 1.4); }
  private wood(f: number, t: number, v: number) { this.thump(f * 1.3, f, t, v * 0.4, 0.06); }
  private metal(t: number, v: number) { const c = this.ctx!, g = c.createGain(); g.connect(this.out!); for (const r of [1, 1.47, 2.09]) this.osc("square", 320 * r, t, t + 0.3, g); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * 0.08, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28); }
  private timp(m: number, t: number, v: number) { const c = this.ctx!, g = c.createGain(); g.connect(this.out!); this.osc("sine", mtof(m), t, t + 1.1, g); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * 0.35, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0); }
}
