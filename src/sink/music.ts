// Sinkhole Havoc's music: a band played live through the site's sound engine (no music files), with its own style for
// every city — slap-bass funk downtown, twangy surf guitar on the harbour, bright pop in the suburbs, a fairground
// organ at the funfair, a desert snake-charm at the oasis, sleigh-bell waltzes in the snow, neon synthwave at night,
// banjo bluegrass on the farm, steel-drum tropical house in the jungle, four-on-the-floor house at the airport,
// hammering industrial in the ironworks and floating space ambient on the Moon. Every stage and every phase gets its
// own seeded melody (a motif that answers itself, AABA), chords and key; titan fights play hotter; the menu gets a calm
// version, so the music never repeats the same way twice.
import { audio } from "@/lib/audio";
import { isPhone } from "@/lib/perf";
import type { Band } from "./realms";

export interface Tune { style: Band; bpm: number; root: number; seed: number; heat: 0 | 1 | 2 }
const SCALES: Record<string, number[]> = {
  maj: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 10], dor: [0, 2, 3, 5, 7, 9, 10], mix: [0, 2, 4, 5, 7, 9, 10], phr: [0, 1, 3, 5, 7, 8, 10],
  phd: [0, 1, 4, 5, 7, 8, 10], pmin: [0, 3, 5, 7, 10, 12, 15], hmin: [0, 2, 3, 5, 7, 8, 11], hira: [0, 2, 3, 7, 8, 12, 14],
};
type Lead = "saw" | "lead" | "square" | "koto" | "flute" | "slide" | "pluck" | "bell" | "glass" | "brass" | "strings" | "marimba" | "organ" | "steel" | "banjo" | "supersaw";
type Bass = "octave" | "pulse" | "sub" | "boom" | "reese" | "wobble" | "drone" | "slap" | "walk";
type Kit = "four" | "chip" | "heavy" | "taiko" | "clip" | "soft" | "metal" | "dnb" | "half" | "tribal" | "glitch" | "epic" | "house" | "funk" | "trap" | "shuffle" | "waltz";
interface Def { scale: string; lead: Lead; lead2: Lead; bass: Bass; pad: "strings" | "choir" | "synth" | "none"; kit: Kit; arp?: "up" | "fast" | "bell"; power?: boolean; busy: number }
const DEF: Record<Band, Def> = {
  funk: { scale: "dor", lead: "brass", lead2: "organ", bass: "slap", pad: "none", kit: "funk", busy: 0.5 },
  surf: { scale: "mix", lead: "slide", lead2: "pluck", bass: "walk", pad: "none", kit: "shuffle", busy: 0.48 },
  pop: { scale: "maj", lead: "supersaw", lead2: "bell", bass: "octave", pad: "synth", kit: "four", arp: "up", busy: 0.42 },
  calliope: { scale: "maj", lead: "organ", lead2: "marimba", bass: "boom", pad: "none", kit: "waltz", busy: 0.55 },
  desert: { scale: "phd", lead: "slide", lead2: "flute", bass: "boom", pad: "synth", kit: "tribal", busy: 0.42 },
  bells: { scale: "maj", lead: "bell", lead2: "strings", bass: "walk", pad: "strings", kit: "waltz", arp: "bell", busy: 0.36 },
  synthwave: { scale: "min", lead: "supersaw", lead2: "lead", bass: "pulse", pad: "synth", kit: "four", arp: "fast", busy: 0.38 },
  bluegrass: { scale: "mix", lead: "banjo", lead2: "flute", bass: "walk", pad: "none", kit: "shuffle", busy: 0.58 },
  tropical: { scale: "maj", lead: "steel", lead2: "marimba", bass: "sub", pad: "synth", kit: "house", busy: 0.46 },
  house: { scale: "min", lead: "organ", lead2: "supersaw", bass: "octave", pad: "synth", kit: "house", arp: "up", busy: 0.4 },
  industrial: { scale: "phr", lead: "lead", lead2: "brass", bass: "reese", pad: "none", kit: "metal", power: true, busy: 0.4 },
  space: { scale: "dor", lead: "glass", lead2: "strings", bass: "drone", pad: "choir", kit: "trap", arp: "bell", busy: 0.28 },
};
const PROGS: Record<string, number[][]> = {
  bright: [[0, 4, 5, 3], [0, 3, 4, 4], [5, 3, 0, 4], [0, 5, 3, 4]],
  dark: [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 6], [0, 5, 3, 4], [0, 1, 0, 6], [0, 5, 6, 4]],
};
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
function rng(seed: number) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return (s >>> 8) / 16777216; }; }

export class SinkMusic {
  private ctx: AudioContext | null = null; private out: GainNode | null = null; private rev: GainNode | null = null;
  private timer = 0; private next = 0; private step = 0; private sps = 0.12;
  private tune: Tune | null = null; private key = ""; private def: Def = DEF.funk; private sc: number[] = SCALES.min;
  private prog: number[] = []; private prog2: number[] = []; private theme: (number | null)[] = []; private theme2: (number | null)[] = [];
  private noise: AudioBuffer | null = null; private dist: WaveShaperNode | null = null; private lite = false;
  playing = false;

  menu(style: Band = "funk") { this.play({ style, bpm: 100, root: 52, seed: 7321, heat: 0 }); }
  play(t: Tune) {
    const key = `${t.style}-${t.seed}-${t.heat}`;
    if (key === this.key && this.playing) return;
    this.stop(0.6);
    this.key = key; this.tune = t; this.def = DEF[t.style];
    this.sc = SCALES[this.def.scale];
    const R = rng(t.seed * 13 + 7);
    const P = PROGS[this.def.scale === "maj" || this.def.scale === "mix" ? "bright" : "dark"];
    this.prog = P[Math.floor(R() * P.length)]; this.prog2 = P[Math.floor(R() * P.length)];
    const bpm = t.bpm * (t.heat === 2 ? 1.05 : t.heat === 0 ? 0.88 : 1);
    this.sps = 60 / bpm / 4;
    // a motif of eight steps that walks up and down the scale, then answers itself: A, A with a lifted ending, B (up a third), A home
    const mk = (busy: number) => {
      const motif: (number | null)[] = []; let deg = [0, 2, 4][Math.floor(R() * 3)];
      for (let i = 0; i < 8; i++) { motif.push(R() < (i % 2 === 0 ? 0.86 : busy) ? deg : null); deg += [-2, -1, 1, 1, 2, -1, 0, 3][Math.floor(R() * 8)]; deg = Math.max(-2, Math.min(9, deg)); }
      const m: (number | null)[] = [];
      for (let p = 0; p < 4; p++) for (let i = 0; i < 8; i++) { let d = motif[i]; if (p === 1 && i >= 6) d = d !== null ? d + 1 : 2; if (p === 2) d = d !== null ? d + 2 : R() < busy ? 4 : null; if (p === 3 && i === 7) d = 0; m.push(d); }
      if (m[0] === null) m[0] = 0; return m;
    };
    this.theme = mk(this.def.busy); this.theme2 = mk(this.def.busy * 0.85); this.theme2[0] = 7;
    this.start();
  }
  private start() {
    const c = audio.ensure(); if (!c) return; this.ctx = c;
    const dest = audio.musicOut; if (!dest) return;
    this.lite = isPhone();
    this.out = c.createGain(); this.out.gain.value = 0.0001; this.out.connect(dest);
    this.out.gain.setTargetAtTime(this.tune?.heat === 0 ? 0.5 : 0.64, c.currentTime + 0.05, 0.4);
    const ro = audio.reverbOut; this.rev = c.createGain(); this.rev.gain.value = this.lite ? 0 : 0.28; this.out.connect(this.rev); if (ro) this.rev.connect(ro);
    if (!this.noise) { const nb = c.createBuffer(1, c.sampleRate, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = nb; }
    if (!this.dist) { const ws = c.createWaveShaper(), cu = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; cu[i] = Math.tanh(x * 3.2); } ws.curve = cu; this.dist = ws; }
    try { this.dist.disconnect(); } catch { /* not connected */ }
    this.dist.connect(this.out);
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
      const sw = this.def.kit === "clip" && this.step % 2 === 1 ? this.sps * 0.25 : 0;
      this.tick(this.step, this.next + sw); this.step++; this.next += this.sps;
    }
  }
  private note(deg: number, oct = 0) { const sc = this.sc, L = sc.length, o = Math.floor(deg / L); return this.tune!.root + sc[((deg % L) + L) % L] + 12 * (o + oct); }
  private tick(i: number, t: number) {
    const T = this.tune!, D = this.def, heat = T.heat, N = 16;
    const bar = Math.floor(i / N), s = i % N, beat = Math.floor(s / 4), sub = s % 4;
    const section = Math.floor(bar / 8) % 4, chorus = section >= 2;
    const ch = (chorus ? this.prog2 : this.prog)[bar % 4];
    const root = this.note(ch, -1), third = this.note(ch + 2, -1), fifth = this.note(ch + 4, -1);
    const sp = this.sps;
    if (s === 0 && D.pad !== "none") this.pad([root + 12, third + 12, fifth + 12], t, sp * N * 0.98, heat === 0 ? 0.02 : 0.027, D.pad);
    this.bassLine(D.bass, s, sub, beat, root, fifth, t, heat);
    if (D.arp && (D.arp === "fast" ? true : sub % 2 === 0)) {
      const seq = [root + 24, third + 24, fifth + 24, third + 36];
      this.voice(D.arp === "bell" ? "bell" : "square", seq[(D.arp === "fast" ? s : s / 2) % 4], t, sp * (D.arp === "fast" ? 0.8 : 1.4), heat === 0 ? 0.01 : D.arp === "fast" ? 0.014 : 0.018);
    }
    if (D.power && heat > 0 && (s === 0 || s === 6 || s === 10)) this.power([root, fifth, root + 12], t, sp * (s === 0 ? 5 : 3), 0.038);
    const th = chorus ? this.theme2 : this.theme, k = ((bar % 2) * N + s) % (N * 2), d = th[k];
    const every = D.lead === "koto" || D.lead === "marimba" || D.lead === "square" || D.kit === "chip" ? 1 : 2;
    if (k % every === 0 && d !== null && (heat > 0 || (bar % 2 === 0 && s % 4 === 0))) {
      const len = th[(k + every) % (N * 2)] === null ? sp * every * 1.9 : sp * every * 0.95;
      this.voice(chorus ? D.lead2 : D.lead, this.note(ch + d, chorus ? 1 : 0) + 12, t, len, heat === 0 ? 0.03 : chorus ? 0.048 : 0.044);
    }
    if (heat === 2 && (s === N - 2 || s === N / 2 - 2) && bar % 2 === 1) this.voice("brass", root + 12, t, sp * 1.2, 0.05);
    this.drums(D.kit, s, beat, sub, bar, t, heat);
  }
  private bassLine(kind: Bass, s: number, sub: number, beat: number, root: number, fifth: number, t: number, heat: 0 | 1 | 2) {
    const sp = this.sps;
    if (heat === 0) { if (s === 0) this.bassNote(root - 12, t, sp * 8, 0.05, "sub"); return; }
    switch (kind) {
      case "octave": if (sub % 2 === 0) this.bassNote(s % 4 === 2 ? root : root - 12, t, sp * 1.6, 0.06, "pluck"); break;
      case "pulse": if (sub % 2 === 0) this.bassNote(s % 8 === 4 ? root : root - 12, t, sp * 1.6, 0.06, "pluck"); break;
      case "sub": if (s === 0 || s === 8 || (heat === 2 && s === 12)) this.bassNote(root - 12, t, sp * 7, 0.07, "sub"); break;
      case "boom": if (sub === 0) this.bassNote(beat === 0 || beat === 2 ? root - 12 : fifth - 12, t, sp * 2, 0.07, "pluck"); break;
      case "reese": if (s === 0 || s === 6 || s === 10) this.reese(root - 12, t, sp * (s === 0 ? 6 : 4), 0.06); break;
      case "wobble": if (s === 0 || s === 8) this.wobble(root - 12, t, sp * 8, 0.07, s === 8 && heat === 2 ? 8 : 4); break;
      case "drone": if (s === 0) this.bassNote(root - 12, t, sp * 16, 0.06, "sub"); break;
      case "slap": if (s === 0 || s === 3 || s === 6 || s === 10 || (heat === 2 && s === 13)) this.bassNote(s === 6 || s === 13 ? root : root - 12, t, sp * 0.9, 0.075, "pluck"); if (s === 7 || s === 14) this.hit(t, 0.06, "bandpass", 1800, 0.03); break;
      case "walk": if (sub === 0) { const w = [root - 12, root - 12 + 4, fifth - 12, root - 12 + 9][beat]; this.bassNote(w, t, sp * 3.2, 0.065, "pluck"); } break;
    }
  }
  private drums(kit: Kit, s: number, beat: number, sub: number, bar: number, t: number, heat: 0 | 1 | 2) {
    const hot = heat === 2;
    if (heat === 0) { if (s === 0 && bar % 2 === 0) this.kick(t, 0.3); if (s === 8 && kit === "taiko") this.tom(70, t, 0.25); return; }
    switch (kit) {
      case "four": if (sub === 0) this.kick(t, 0.7); if (s === 4 || s === 12) { this.snare(t, 0.45); this.clap(t, 0.2); } if (sub === 2) this.hat(t, 0.09); break;
      case "chip": if (s === 0 || s === 8 || s === 10) this.kick(t, 0.55); if (s === 4 || s === 12) this.hit(t, 0.16, "bandpass", 2400, 0.08); if (sub % 2 === 0) this.hit(t, 0.05, "highpass", 9000, 0.02); break;
      case "heavy": if (sub === 0 || (hot && s === 14)) this.kick(t, 0.75); if (s === 4 || s === 12) { this.snare(t, 0.7); this.clap(t, 0.25); } if (sub % 2 === 0) this.hat(t, 0.07); if (s === 0 && bar % 4 === 0) this.cym(t, 0.14); break;
      case "taiko": if (s === 0 || s === 6) this.tom(62, t, 0.75); if (s === 10 || (hot && s === 14)) this.tom(90, t, 0.45); if (s === 12) this.wood(900, t, 0.22); if (sub === 2 && hot) this.wood(1300, t, 0.08); break;
      case "clip": if (sub === 0) this.wood(beat % 2 === 0 ? 700 : 520, t, 0.26); if (sub === 2) this.tom(160, t, 0.18); if (s === 0 || s === 10) this.kick(t, 0.45); if (s === 12) this.snare(t, 0.3); break;
      case "soft": if (s === 0 || s === 10) this.kick(t, 0.35); if (s === 8) this.hit(t, 0.12, "bandpass", 3000, 0.08); if (sub === 2) this.hat(t, 0.03); break;
      case "metal": if (sub % 2 === 0 || hot) this.kick(t, 0.55); if (s === 4 || s === 12) this.snare(t, 0.6); this.hat(t, 0.05); if (s === 0 && bar % 2 === 0) this.cym(t, 0.14); break;
      case "dnb": if (s === 0 || s === 10) this.kick(t, 0.72); if (s === 4 || s === 12) this.snare(t, 0.62); if (s === 7 || s === 15) this.snare(t, 0.16); if (sub % 2 === 0 || hot) this.hat(t, 0.06); break;
      case "half": if (s === 0 || (s === 3 && hot)) this.kick(t, 0.8); if (s === 8) { this.snare(t, 0.75); this.clap(t, 0.3); } if (sub === 0 || sub === 2) this.hat(t, 0.06); if (hot && s >= 13) this.hat(t, 0.08); break;
      case "tribal": if (s % 4 === 0) this.tom(s % 8 === 0 ? 80 : 120, t, 0.5); if (s % 4 === 3) this.tom(150, t, 0.25); if (sub === 2) this.wood(1100, t, 0.1); if (hot && sub === 1) this.wood(1500, t, 0.06); break;
      case "glitch": if (s === 0 || (s === 11 && bar % 2 === 1)) this.kick(t, 0.6); if (s === 8) this.snare(t, 0.4); if (sub === 1 || (hot && sub === 3)) this.hit(t, 0.05, "highpass", 8000 + (s % 3) * 1500, 0.02); break;
      case "house": if (sub === 0) this.kick(t, 0.72); if (sub === 2) this.hat(t, 0.11); if (s === 4 || s === 12) this.clap(t, 0.32); if (hot && sub === 3) this.hat(t, 0.04); break;
      case "funk": if (s === 0 || s === 7 || s === 10) this.kick(t, 0.65); if (s === 4 || s === 12) this.snare(t, 0.6); if (s === 15 && bar % 2) this.snare(t, 0.18); this.hat(t, sub % 2 === 0 ? 0.08 : 0.035); break;
      case "trap": if (s === 0 || s === 11) this.kick(t, 0.66); if (s === 8) { this.snare(t, 0.55); this.clap(t, 0.25); } this.hat(t, s % 2 === 0 ? 0.06 : (hot && bar % 2 ? 0.05 : 0.02)); if (hot && s >= 12 && s % 1 === 0 && bar % 4 === 3) this.hat(t + this.sps * 0.5, 0.04); break;
      case "shuffle": if (s === 0 || s === 8) this.kick(t, 0.5); if (s === 4 || s === 12) this.snare(t, 0.42); if (sub === 0 || sub === 3) this.hat(t, 0.07); break;
      case "waltz": { const w = s % 12; if (w === 0) this.kick(t, 0.5); if (w === 4 || w === 8) { this.hit(t, 0.1, "bandpass", 3200, 0.05); this.wood(1200, t, 0.08); } if (hot && w === 10) this.snare(t, 0.2); break; }
      case "epic": if (s === 0 || s === 8) this.tom(55, t, 0.85); if (s === 6 || s === 14) this.tom(80, t, 0.4); if (s === 4 || s === 12) this.snare(t, 0.5); if (s === 0 && bar % 4 === 0) this.cym(t, 0.16); break;
    }
    if (bar % 8 === 7 && s >= 12) this.snare(t, 0.2);
  }

  // ---------------------------------------------------------------- voices
  private env(g: GainNode, t: number, a: number, peak: number, dur: number, rel = 0.1) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + Math.max(a, dur)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel); }
  private osc(type: OscillatorType, f: number, t: number, end: number, to: AudioNode, det = 0) { const o = this.ctx!.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(to); o.start(t); o.stop(end); return o; }
  private voice(kind: Lead, m: number, t: number, dur: number, vol: number) {
    const c = this.ctx!, g = c.createGain(), f = mtof(m);
    g.connect(this.out!);
    switch (kind) {
      case "saw": case "lead": case "brass": case "strings": {
        const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = kind === "brass" ? 2000 : kind === "strings" ? 3000 : 2600; lp.Q.value = 1; lp.connect(g);
        const o = this.osc("sawtooth", f, t, t + dur + 0.3, lp, 7);
        if (!this.lite) this.osc("sawtooth", f, t, t + dur + 0.3, lp, -7);
        const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = kind === "strings" ? 5.5 : 5; lg.gain.value = f * 0.005; lfo.connect(lg); lg.connect(o.frequency); lfo.start(t + 0.1); lfo.stop(t + dur + 0.3);
        if (kind === "lead" && this.dist) { g.disconnect(); g.connect(this.dist); }
        this.env(g, t, kind === "strings" ? 0.12 : kind === "brass" ? 0.05 : 0.02, vol, dur, kind === "strings" ? 0.3 : 0.15); break;
      }
      case "square": {
        const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2600; lp.connect(g);
        this.osc("square", f, t, t + dur + 0.1, lp); this.env(g, t, 0.004, vol * 0.85, dur * 0.8, 0.05); break;
      }
      case "koto": case "pluck": {
        const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = kind === "koto" ? 7 : 2; lp.connect(g);
        lp.frequency.setValueAtTime(kind === "koto" ? 6000 : 4000, t); lp.frequency.exponentialRampToValueAtTime(kind === "koto" ? 1100 : 700, t + 0.35);
        this.osc(kind === "koto" ? "triangle" : "sawtooth", f, t, t + 0.9, lp);
        if (kind === "koto" && !this.lite) this.osc("sine", f * 2, t, t + 0.4, lp);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * 1.4, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + (kind === "koto" ? 0.8 : dur + 0.3)); break;
      }
      case "flute": case "slide": {
        const o = this.osc(kind === "flute" ? "sine" : "triangle", kind === "slide" ? f * 0.96 : f, t, t + dur + 0.2, g);
        if (kind === "slide") o.frequency.linearRampToValueAtTime(f, t + 0.09);
        const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 5.5; lg.gain.value = f * 0.008; lfo.connect(lg); lg.connect(o.frequency); lfo.start(t + 0.05); lfo.stop(t + dur + 0.2);
        if (kind === "flute") { const nz = c.createBufferSource(); nz.buffer = this.noise; const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = f * 2; bp.Q.value = 3; const ng = c.createGain(); ng.gain.value = 0.12; nz.connect(bp); bp.connect(ng); ng.connect(g); nz.start(t, Math.random() * 0.5); nz.stop(t + dur + 0.2); }
        this.env(g, t, 0.04, vol * 1.3, dur, 0.12); break;
      }
      case "bell": case "glass": {
        this.osc("sine", f, t, t + 1.6, g);
        if (!this.lite) { const g2 = c.createGain(); g2.gain.value = kind === "glass" ? 0.5 : 0.35; g2.connect(g); this.osc("sine", f * (kind === "glass" ? 3.01 : 2.76), t, t + 0.6, g2); }
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * 1.4, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + (kind === "glass" ? 1.5 : 1.2)); break;
      }
      case "organ": {
        for (const [r, a] of [[1, 1], [2, 0.5], [4, 0.25]] as [number, number][]) { const g2 = c.createGain(); g2.gain.value = a; g2.connect(g); this.osc("sine", f * r, t, t + dur + 0.1, g2); if (this.lite) break; }
        const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 6.5; lg.gain.value = vol * 0.25; lfo.connect(lg); lg.connect(g.gain); lfo.start(t); lfo.stop(t + dur + 0.1);
        this.env(g, t, 0.01, vol * 1.1, dur, 0.06); break;
      }
      case "steel": {
        this.osc("sine", f, t, t + 0.8, g); if (!this.lite) { const g2 = c.createGain(); g2.gain.value = 0.3; g2.connect(g); this.osc("sine", f * 2.02, t, t + 0.4, g2); const g3 = c.createGain(); g3.gain.value = 0.15; g3.connect(g); this.osc("triangle", f * 3.98, t, t + 0.2, g3); }
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * 1.5, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7); break;
      }
      case "banjo": {
        const lp = c.createBiquadFilter(); lp.type = "bandpass"; lp.frequency.value = f * 3; lp.Q.value = 1.4; lp.connect(g);
        this.osc("sawtooth", f, t, t + 0.4, lp); this.osc("square", f * 2, t, t + 0.25, lp);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * 1.8, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32); break;
      }
      case "supersaw": {
        const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 3200; lp.Q.value = 0.8; lp.connect(g);
        for (const d of this.lite ? [0, 12] : [-14, -6, 0, 6, 14]) this.osc("sawtooth", f, t, t + dur + 0.25, lp, d);
        this.env(g, t, 0.015, vol * (this.lite ? 0.8 : 0.55), dur, 0.18); break;
      }
      case "marimba": {
        this.osc("sine", f, t, t + 0.5, g); if (!this.lite) { const g2 = c.createGain(); g2.gain.value = 0.25; g2.connect(g); this.osc("sine", f * 4, t, t + 0.12, g2); }
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * 1.6, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42); break;
      }
    }
  }
  private pad(ms: number[], t: number, dur: number, vol: number, kind: Def["pad"]) {
    const c = this.ctx!, g = c.createGain(), f = c.createBiquadFilter();
    f.type = kind === "choir" ? "bandpass" : "lowpass"; f.frequency.value = kind === "choir" ? 900 : kind === "synth" ? 1400 : 1100; f.Q.value = kind === "choir" ? 0.7 : 0.8;
    f.connect(g); g.connect(this.out!);
    const voices = this.lite ? ms.slice(0, 2) : ms;
    for (const m of voices) this.osc(kind === "choir" ? "triangle" : "sawtooth", mtof(m), t, t + dur + 0.5, f, kind === "synth" ? 9 : -6);
    this.env(g, t, dur * 0.25, vol, dur, 0.4);
  }
  private power(ms: number[], t: number, dur: number, vol: number) {
    const c = this.ctx!, g = c.createGain(); g.connect(this.dist ?? this.out!);
    for (const m of ms) this.osc("sawtooth", mtof(m), t, t + dur + 0.1, g, 5);
    this.env(g, t, 0.01, vol, dur, 0.08);
  }
  private bassNote(m: number, t: number, dur: number, vol: number, kind: "pluck" | "sub") {
    const c = this.ctx!, g = c.createGain(); g.connect(this.out!);
    if (kind === "sub") { this.osc("sine", mtof(m), t, t + dur + 0.2, g); this.osc("triangle", mtof(m), t, t + dur + 0.2, g); this.env(g, t, 0.02, vol, dur, 0.15); }
    else { const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(1300, t); lp.frequency.exponentialRampToValueAtTime(220, t + 0.25); lp.connect(g); this.osc("sawtooth", mtof(m), t, t + dur + 0.2, lp); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * 1.3, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.15); }
  }
  /** drum-and-bass reese: two detuned saws, a slowly moving low-pass */
  private reese(m: number, t: number, dur: number, vol: number) {
    const c = this.ctx!, g = c.createGain(), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 2; lp.frequency.setValueAtTime(380, t); lp.frequency.linearRampToValueAtTime(900, t + dur * 0.5); lp.frequency.linearRampToValueAtTime(420, t + dur);
    lp.connect(g); g.connect(this.out!);
    this.osc("sawtooth", mtof(m), t, t + dur + 0.2, lp, 12); this.osc("sawtooth", mtof(m), t, t + dur + 0.2, lp, -12); if (!this.lite) this.osc("sine", mtof(m - 12), t, t + dur + 0.2, g);
    this.env(g, t, 0.01, vol, dur, 0.1);
  }
  /** dubstep wobble: a saw through a low-pass that an LFO opens and closes */
  private wobble(m: number, t: number, dur: number, vol: number, rate: number) {
    const c = this.ctx!, g = c.createGain(), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 6; lp.frequency.value = 500;
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.type = "sine"; lfo.frequency.value = rate / (this.sps * 16) / 2; lg.gain.value = 420; lfo.connect(lg); lg.connect(lp.frequency); lfo.start(t); lfo.stop(t + dur + 0.2);
    lp.connect(g); g.connect(this.out!);
    this.osc("sawtooth", mtof(m), t, t + dur + 0.2, lp, 5); this.osc("square", mtof(m), t, t + dur + 0.2, lp, -5);
    this.env(g, t, 0.01, vol, dur, 0.1);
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
  private kick(t: number, v: number) { this.thump(130, 44, t, v * 0.58, 0.32); }
  private tom(f: number, t: number, v: number) { this.thump(f * 1.6, f, t, v * 0.48, 0.42); }
  private snare(t: number, v: number) { this.hit(t, v * 0.26, "bandpass", 1900, 0.16); this.thump(240, 170, t, v * 0.12, 0.08); }
  private clap(t: number, v: number) { for (let k = 0; k < 3; k++) this.hit(t + k * 0.011, v * 0.18, "bandpass", 1500, 0.09); }
  private hat(t: number, v: number) { this.hit(t, v, "highpass", 7500, 0.045); }
  private cym(t: number, v: number) { this.hit(t, v, "highpass", 5200, 1.4); }
  private wood(f: number, t: number, v: number) { this.thump(f * 1.3, f, t, v * 0.4, 0.06); }
}
