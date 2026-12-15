// Wishwater Isles' music: a little island band played live through the site's sound engine (no music files), with its
// own sound on every isle — a strummed ukulele and shakers on Sunpetal Shore, koto and soft taps in Blossom Bay, kalimba
// and log drums in the Mango Jungle, steel pans and a soca beat in Coral Lagoon, a fiddle hoedown in Harvest Hollow, a
// music-box waltz on Frostfloe Isle, thundering taiko on Ember Peak, bouncy chiptune on Candy Cay, neon funk on the
// pier, a floating harp in the clouds, glassy chimes in the Crystal Grotto and an accordion sea shanty in Rummage Keep.
// Every stage and every phase is seeded with its own melody (a motif that answers itself, AABA), chords and key; the
// time of day shades it (softer at night, brighter at dawn), boss battles play hotter and the home screen gets a calm
// take, so the island never sounds the same way twice.
import { audio } from "@/lib/audio";
import { isPhone } from "@/lib/perf";
import type { Band } from "./islands";

export interface Tune { band: Band; bpm: number; root: number; seed: number; heat: 0 | 1 | 2; night?: boolean }
const SCALES: Record<string, number[]> = {
  maj: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 10], dor: [0, 2, 3, 5, 7, 9, 10], mix: [0, 2, 4, 5, 7, 9, 10], lyd: [0, 2, 4, 6, 7, 9, 11],
  pent: [0, 2, 4, 7, 9, 12, 14], hira: [0, 2, 3, 7, 8, 12, 14], phr: [0, 1, 3, 5, 7, 8, 10],
};
type Lead = "uke" | "koto" | "kalimba" | "steel" | "fiddle" | "box" | "shaku" | "chip" | "clav" | "harp" | "glass" | "accordion" | "whistle" | "brass" | "marimba" | "synth";
type Bass = "pluck" | "sub" | "walk" | "boom" | "octave" | "slap" | "drone" | "tuba";
type Kit = "shaker" | "soft" | "logs" | "soca" | "hoedown" | "waltz" | "taiko" | "chip" | "funk" | "airy" | "chime" | "shanty";
interface Def { scale: string; lead: Lead; lead2: Lead; bass: Bass; pad: "warm" | "choir" | "glass" | "none"; kit: Kit; strum?: boolean; arp?: "up" | "harp" | "box"; busy: number; swing?: number; three?: boolean }
const DEF: Record<Band, Def> = {
  uke: { scale: "maj", lead: "whistle", lead2: "marimba", bass: "pluck", pad: "none", kit: "shaker", strum: true, busy: 0.5, swing: 0.18 },
  koto: { scale: "hira", lead: "koto", lead2: "shaku", bass: "sub", pad: "warm", kit: "soft", busy: 0.42 },
  jungle: { scale: "pent", lead: "kalimba", lead2: "marimba", bass: "boom", pad: "warm", kit: "logs", busy: 0.55 },
  calypso: { scale: "maj", lead: "steel", lead2: "steel", bass: "octave", pad: "none", kit: "soca", strum: true, busy: 0.52 },
  fiddle: { scale: "mix", lead: "fiddle", lead2: "whistle", bass: "walk", pad: "none", kit: "hoedown", busy: 0.6, swing: 0.22 },
  musicbox: { scale: "maj", lead: "box", lead2: "glass", bass: "drone", pad: "warm", kit: "waltz", arp: "box", busy: 0.4, three: true },
  taiko: { scale: "phr", lead: "shaku", lead2: "brass", bass: "boom", pad: "choir", kit: "taiko", busy: 0.4 },
  chip: { scale: "maj", lead: "chip", lead2: "chip", bass: "octave", pad: "none", kit: "chip", arp: "up", busy: 0.58 },
  neonfunk: { scale: "dor", lead: "clav", lead2: "synth", bass: "slap", pad: "warm", kit: "funk", busy: 0.5 },
  harp: { scale: "lyd", lead: "harp", lead2: "whistle", bass: "sub", pad: "choir", kit: "airy", arp: "harp", busy: 0.36 },
  crystal: { scale: "dor", lead: "glass", lead2: "harp", bass: "drone", pad: "glass", kit: "chime", arp: "box", busy: 0.32 },
  shanty: { scale: "min", lead: "accordion", lead2: "whistle", bass: "tuba", pad: "none", kit: "shanty", strum: true, busy: 0.55, three: true },
};
const PROGS: Record<string, number[][]> = {
  bright: [[0, 4, 5, 3], [0, 3, 4, 4], [5, 3, 0, 4], [0, 5, 3, 4], [0, 3, 0, 4]],
  dark: [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 6], [0, 5, 3, 4], [0, 1, 0, 6]],
};
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
function rng(seed: number) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return (s >>> 8) / 16777216; }; }

export class WishMusic {
  private ctx: AudioContext | null = null; private out: GainNode | null = null; private rev: GainNode | null = null;
  private timer = 0; private next = 0; private step = 0; private sps = 0.12;
  private tune: Tune | null = null; private key = ""; private def: Def = DEF.uke; private sc: number[] = SCALES.maj;
  private prog: number[] = []; private prog2: number[] = []; private theme: (number | null)[] = []; private theme2: (number | null)[] = [];
  private noise: AudioBuffer | null = null; private lite = false;
  playing = false;

  menu(band: Band = "uke") { this.play({ band, bpm: 92, root: 55, seed: 4127, heat: 0 }); }
  play(t: Tune) {
    const key = `${t.band}-${t.seed}-${t.heat}-${t.night ? 1 : 0}`;
    if (key === this.key && this.playing) return;
    this.stop(0.7);
    this.key = key; this.tune = t; this.def = DEF[t.band];
    this.sc = SCALES[this.def.scale];
    const R = rng(t.seed * 13 + 7);
    const P = PROGS[this.def.scale === "maj" || this.def.scale === "mix" || this.def.scale === "lyd" || this.def.scale === "pent" ? "bright" : "dark"];
    this.prog = P[Math.floor(R() * P.length)]; this.prog2 = P[Math.floor(R() * P.length)];
    const bpm = t.bpm * (t.heat === 2 ? 1.06 : t.heat === 0 ? 0.88 : 1) * (t.night ? 0.95 : 1);
    this.sps = 60 / bpm / 4;
    // a motif of eight steps that walks the scale and answers itself: A, A with a lifted ending, B (up a third), A home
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
    this.out.gain.setTargetAtTime(this.tune?.heat === 0 ? 0.5 : this.tune?.night ? 0.56 : 0.64, c.currentTime + 0.05, 0.45);
    const ro = audio.reverbOut; this.rev = c.createGain(); this.rev.gain.value = this.lite ? 0 : this.def.pad === "glass" || this.def.lead === "harp" ? 0.42 : 0.3; this.out.connect(this.rev); if (ro) this.rev.connect(ro);
    if (!this.noise) { const nb = c.createBuffer(1, c.sampleRate, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = nb; }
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
    const T = this.tune!, D = this.def, heat = T.heat, N = D.three ? 12 : 16;
    const bar = Math.floor(i / N), s = i % N, beat = Math.floor(s / 4), sub = s % 4;
    const section = Math.floor(bar / 8) % 4, chorus = section >= 2;
    const ch = (chorus ? this.prog2 : this.prog)[bar % 4];
    const root = this.note(ch, -1), third = this.note(ch + 2, -1), fifth = this.note(ch + 4, -1);
    const sp = this.sps, soft = heat === 0 || T.night;
    if (s === 0 && D.pad !== "none") this.pad([root + 12, third + 12, fifth + 12], t, sp * N * 0.98, soft ? 0.018 : 0.025, D.pad);
    // strummed chords (ukulele, steel-pan comping, accordion pumps)
    if (D.strum && heat > 0) {
      const hitOn = D.three ? s % 4 === 0 && s > 0 : s === 2 || s === 6 || s === 10 || s === 14 || (heat === 2 && s === 12);
      if (hitOn) this.strum([root + 12, third + 12, fifth + 12, root + 24], t, D.lead === "accordion" ? "accordion" : D.lead === "steel" ? "steel" : "uke", soft ? 0.016 : 0.022);
    }
    this.bassLine(D.bass, s, sub, beat, root, fifth, t, heat, N);
    if (D.arp && (D.arp === "harp" ? true : sub % 2 === 0)) {
      const seq = [root + 24, third + 24, fifth + 24, third + 36];
      const kind: Lead = D.arp === "up" ? "chip" : D.arp === "harp" ? "harp" : "box";
      this.voice(kind, seq[(D.arp === "harp" ? s : s / 2) % 4], t, sp * (D.arp === "harp" ? 1.6 : 1.3), heat === 0 ? 0.008 : D.arp === "harp" ? 0.012 : 0.015);
    }
    const th = chorus ? this.theme2 : this.theme, k = ((bar % 2) * N + s) % (N * 2), d = th[k % th.length];
    const every = D.lead === "koto" || D.lead === "kalimba" || D.lead === "chip" || D.lead === "marimba" || D.lead === "box" ? 1 : 2;
    if (k % every === 0 && d !== null && (heat > 0 || (bar % 2 === 0 && s % 4 === 0))) {
      const len = th[(k + every) % th.length] === null ? sp * every * 1.9 : sp * every * 0.95;
      this.voice(chorus ? D.lead2 : D.lead, this.note(ch + d, chorus ? 1 : 0) + 12, t, len, soft ? 0.03 : chorus ? 0.046 : 0.042);
    }
    if (heat === 2 && (s === N - 2 || s === N / 2 - 2) && bar % 2 === 1) this.voice("brass", root + 12, t, sp * 1.2, 0.05);
    this.drums(D.kit, s, beat, sub, bar, t, heat, N);
  }
  private bassLine(kind: Bass, s: number, sub: number, beat: number, root: number, fifth: number, t: number, heat: 0 | 1 | 2, N: number) {
    const sp = this.sps;
    if (heat === 0) { if (s === 0) this.bassNote(root - 12, t, sp * 8, 0.045, "sub"); return; }
    switch (kind) {
      case "pluck": if (s === 0 || s === 6 || s === 8 || (heat === 2 && s === 14)) this.bassNote(s === 6 ? fifth - 12 : root - 12, t, sp * 1.8, 0.06, "pluck"); break;
      case "octave": if (sub % 2 === 0) this.bassNote(s % 4 === 2 ? root : root - 12, t, sp * 1.6, 0.055, "pluck"); break;
      case "sub": if (s === 0 || s === 8 || (heat === 2 && s === 12)) this.bassNote(root - 12, t, sp * 7, 0.065, "sub"); break;
      case "boom": if (sub === 0) this.bassNote(beat === 0 || beat === 2 ? root - 12 : fifth - 12, t, sp * 2, 0.065, "pluck"); break;
      case "drone": if (s === 0) this.bassNote(root - 12, t, sp * N, 0.05, "sub"); break;
      case "slap": if (s === 0 || s === 3 || s === 6 || s === 10 || (heat === 2 && s === 13)) this.bassNote(s === 6 || s === 13 ? root : root - 12, t, sp * 0.9, 0.07, "pluck"); if (s === 7 || s === 14) this.hit(t, 0.05, "bandpass", 1800, 0.03); break;
      case "walk": if (sub === 0) { const w = [root - 12, root - 12 + 4, fifth - 12, root - 12 + 9][beat % 4]; this.bassNote(w, t, sp * 3.2, 0.06, "pluck"); } break;
      case "tuba": if (s % 4 === 0) this.bassNote(s % 8 === 0 ? root - 12 : fifth - 12, t, sp * 2.4, 0.07, "tuba"); break;
    }
  }
  private drums(kit: Kit, s: number, beat: number, sub: number, bar: number, t: number, heat: 0 | 1 | 2, N: number) {
    const hot = heat === 2;
    if (heat === 0) { if (s === 0 && bar % 2 === 0) this.kick(t, 0.25); if (s === 8 && kit === "taiko") this.tom(70, t, 0.22); if (sub === 2 && kit === "shaker") this.shake(t, 0.03); return; }
    switch (kit) {
      case "shaker": if (s === 0 || s === 10) this.kick(t, 0.5); if (s === 4 || s === 12) this.cajon(t, 0.45); this.shake(t, sub % 2 === 0 ? 0.06 : 0.03); if (hot && s === 14) this.cajon(t, 0.25); break;
      case "soft": if (s === 0 || s === 10) this.kick(t, 0.35); if (s === 8) this.wood(900, t, 0.18); if (sub === 2) this.hat(t, 0.025); break;
      case "logs": if (s === 0 || s === 7 || s === 10) this.tom(s === 7 ? 140 : 95, t, 0.5); if (sub === 2) this.wood(1000 + (s % 3) * 180, t, 0.14); this.shake(t, sub % 2 === 0 ? 0.04 : 0.02); if (hot && s === 14) this.tom(180, t, 0.3); break;
      case "soca": if (sub === 0) this.kick(t, 0.6); if (s === 3 || s === 6 || s === 11 || s === 14) this.cajon(t, 0.32); if (sub === 2) this.hat(t, 0.08); if (s === 12) this.clap(t, 0.25); break;
      case "hoedown": if (s === 0 || s === 8) this.kick(t, 0.5); if (s === 4 || s === 12) this.snare(t, 0.4); if (sub === 2) this.wood(1300, t, 0.1); this.shake(t, 0.03); break;
      case "waltz": { const w = s % N; if (w === 0) this.kick(t, 0.42); if (w === 4 || w === 8) { this.wood(1500, t, 0.08); this.hit(t, 0.05, "highpass", 9000, 0.05); } if (hot && w === 10) this.snare(t, 0.18); break; }
      case "taiko": if (s === 0 || s === 6) this.tom(60, t, 0.75); if (s === 10 || (hot && s === 14)) this.tom(88, t, 0.45); if (s === 12) this.wood(900, t, 0.22); if (sub === 2 && hot) this.wood(1300, t, 0.08); if (s === 0 && bar % 4 === 0) this.cym(t, 0.1); break;
      case "chip": if (s === 0 || s === 8 || s === 10) this.kick(t, 0.5); if (s === 4 || s === 12) this.hit(t, 0.15, "bandpass", 2400, 0.08); if (sub % 2 === 0) this.hit(t, 0.045, "highpass", 9000, 0.02); break;
      case "funk": if (s === 0 || s === 7 || s === 10) this.kick(t, 0.62); if (s === 4 || s === 12) { this.snare(t, 0.55); this.clap(t, 0.18); } if (s === 15 && bar % 2) this.snare(t, 0.16); this.hat(t, sub % 2 === 0 ? 0.075 : 0.03); break;
      case "airy": if (s === 0) this.kick(t, 0.3); if (s === 8) this.hit(t, 0.08, "bandpass", 3200, 0.1); if (sub === 2) this.hat(t, 0.02); if (s % 8 === 4) this.chime(2400 + (bar % 4) * 300, t, 0.05); break;
      case "chime": if (s === 0 || s === 10) this.kick(t, 0.32); if (s === 8) this.snare(t, 0.2); if (sub === 2) this.chime(3000 + ((s * 7) % 5) * 400, t, 0.035); break;
      case "shanty": { const w = s % N; if (w === 0 || w === 6) this.kick(t, 0.55); if (w === 3 || w === 9) { this.clap(t, 0.28); this.wood(800, t, 0.12); } if (sub === 2) this.shake(t, 0.03); if (hot && w === 11) this.snare(t, 0.25); break; }
    }
    if (bar % 8 === 7 && s >= N - 4) this.snare(t, 0.18);
  }

  // ---------------------------------------------------------------- voices
  private env(g: GainNode, t: number, a: number, peak: number, dur: number, rel = 0.1) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + Math.max(a, dur)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel); }
  private osc(type: OscillatorType, f: number, t: number, end: number, to: AudioNode, det = 0) { const o = this.ctx!.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(to); o.start(t); o.stop(end); return o; }
  private pluckEnv(g: GainNode, t: number, vol: number, decay: number) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + decay); }
  private voice(kind: Lead, m: number, t: number, dur: number, vol: number) {
    const c = this.ctx!, g = c.createGain(), f = mtof(m);
    g.connect(this.out!);
    switch (kind) {
      case "uke": case "koto": {
        // a nylon pluck: a bright triangle/saw through a closing low-pass (koto rings longer, with a twang)
        const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = kind === "koto" ? 7 : 3; lp.connect(g);
        lp.frequency.setValueAtTime(kind === "koto" ? 6000 : 4200, t); lp.frequency.exponentialRampToValueAtTime(kind === "koto" ? 1100 : 900, t + 0.3);
        this.osc("triangle", f, t, t + 0.9, lp); if (!this.lite) this.osc("sawtooth", f * 2, t, t + 0.25, lp, 4);
        this.pluckEnv(g, t, vol * 1.4, kind === "koto" ? 0.85 : 0.5); break;
      }
      case "kalimba": case "marimba": case "box": {
        // tines and bars: a sine with a quick metallic overtone (the music box sits an octave up and rings)
        const up = kind === "box" ? 2 : 1; this.osc("sine", f * up, t, t + 1.2, g);
        if (!this.lite) { const g2 = c.createGain(); g2.gain.value = kind === "kalimba" ? 0.4 : 0.22; g2.connect(g); this.osc("sine", f * up * (kind === "kalimba" ? 5.4 : 4), t, t + 0.12, g2); }
        this.pluckEnv(g, t, vol * (kind === "box" ? 1.1 : 1.5), kind === "box" ? 1.0 : kind === "kalimba" ? 0.55 : 0.42); break;
      }
      case "steel": {
        this.osc("sine", f, t, t + 0.8, g);
        if (!this.lite) { const g2 = c.createGain(); g2.gain.value = 0.3; g2.connect(g); this.osc("sine", f * 2.02, t, t + 0.4, g2); const g3 = c.createGain(); g3.gain.value = 0.14; g3.connect(g); this.osc("triangle", f * 3.98, t, t + 0.2, g3); }
        this.pluckEnv(g, t, vol * 1.5, 0.7); break;
      }
      case "fiddle": case "accordion": case "brass": case "synth": {
        // bowed and blown: detuned saws (squares for the accordion's reeds) with vibrato and a soft swell
        const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = kind === "accordion" ? 2400 : kind === "brass" ? 2000 : kind === "synth" ? 3000 : 3400; lp.Q.value = 1.2; lp.connect(g);
        const w: OscillatorType = kind === "accordion" ? "square" : "sawtooth";
        const o = this.osc(w, f, t, t + dur + 0.3, lp, kind === "accordion" ? 9 : 5);
        if (!this.lite) this.osc(w, f, t, t + dur + 0.3, lp, kind === "accordion" ? -9 : -5);
        const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = kind === "fiddle" ? 6 : 5; lg.gain.value = f * (kind === "fiddle" ? 0.008 : 0.004); lfo.connect(lg); lg.connect(o.frequency); lfo.start(t + 0.12); lfo.stop(t + dur + 0.3);
        this.env(g, t, kind === "fiddle" ? 0.06 : kind === "accordion" ? 0.03 : 0.04, vol * (kind === "accordion" ? 0.7 : 0.9), dur, kind === "fiddle" ? 0.18 : 0.12); break;
      }
      case "whistle": case "shaku": {
        // breathy pipes: a sine (a soft triangle for the bamboo flute) with vibrato and a breath of noise
        const o = this.osc(kind === "whistle" ? "sine" : "triangle", kind === "shaku" ? f * 0.97 : f, t, t + dur + 0.2, g);
        if (kind === "shaku") o.frequency.linearRampToValueAtTime(f, t + 0.12);
        const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 5.5; lg.gain.value = f * 0.007; lfo.connect(lg); lg.connect(o.frequency); lfo.start(t + 0.08); lfo.stop(t + dur + 0.2);
        if (this.noise) { const nz = c.createBufferSource(); nz.buffer = this.noise; const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = f * 2; bp.Q.value = 3; const ng = c.createGain(); ng.gain.value = kind === "shaku" ? 0.2 : 0.1; nz.connect(bp); bp.connect(ng); ng.connect(g); nz.start(t, Math.random() * 0.5); nz.stop(t + dur + 0.2); }
        this.env(g, t, 0.04, vol * 1.3, dur, 0.12); break;
      }
      case "chip": { const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 3200; lp.connect(g); this.osc("square", f, t, t + dur + 0.1, lp); this.env(g, t, 0.003, vol * 0.8, dur * 0.8, 0.04); break; }
      case "clav": {
        const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.setValueAtTime(f * 4, t); bp.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.2); bp.Q.value = 3; bp.connect(g);
        this.osc("square", f, t, t + 0.35, bp); this.osc("sawtooth", f * 2, t, t + 0.2, bp, 6); this.pluckEnv(g, t, vol * 2, 0.3); break;
      }
      case "harp": case "glass": {
        this.osc(kind === "harp" ? "triangle" : "sine", f, t, t + 1.8, g);
        if (!this.lite) { const g2 = c.createGain(); g2.gain.value = kind === "glass" ? 0.5 : 0.22; g2.connect(g); this.osc("sine", f * (kind === "glass" ? 3.01 : 2), t, t + 0.7, g2); }
        this.pluckEnv(g, t, vol * 1.4, kind === "glass" ? 1.6 : 1.3); break;
      }
    }
  }
  private strum(ms: number[], t: number, kind: "uke" | "steel" | "accordion", vol: number) {
    const n = this.lite ? 2 : ms.length;
    for (let k = 0; k < n; k++) this.voice(kind === "accordion" ? "accordion" : kind, ms[k], t + k * (kind === "accordion" ? 0 : 0.014), this.sps * (kind === "accordion" ? 1.6 : 1), vol);
  }
  private pad(ms: number[], t: number, dur: number, vol: number, kind: Def["pad"]) {
    const c = this.ctx!, g = c.createGain(), f = c.createBiquadFilter();
    f.type = kind === "choir" ? "bandpass" : "lowpass"; f.frequency.value = kind === "choir" ? 900 : kind === "glass" ? 2400 : 1200; f.Q.value = kind === "choir" ? 0.7 : 0.8;
    f.connect(g); g.connect(this.out!);
    const voices = this.lite ? ms.slice(0, 2) : ms;
    for (const m of voices) this.osc(kind === "choir" ? "triangle" : kind === "glass" ? "sine" : "sawtooth", mtof(kind === "glass" ? m + 12 : m), t, t + dur + 0.5, f, kind === "warm" ? 8 : -5);
    this.env(g, t, dur * 0.25, kind === "glass" ? vol * 1.4 : vol, dur, 0.4);
  }
  private bassNote(m: number, t: number, dur: number, vol: number, kind: "pluck" | "sub" | "tuba") {
    const c = this.ctx!, g = c.createGain(); g.connect(this.out!);
    if (kind === "sub") { this.osc("sine", mtof(m), t, t + dur + 0.2, g); this.osc("triangle", mtof(m), t, t + dur + 0.2, g); this.env(g, t, 0.02, vol, dur, 0.15); }
    else if (kind === "tuba") { const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 600; lp.connect(g); this.osc("sawtooth", mtof(m), t, t + dur + 0.2, lp); this.osc("sine", mtof(m), t, t + dur + 0.2, g); this.env(g, t, 0.03, vol, dur * 0.8, 0.1); }
    else { const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(1300, t); lp.frequency.exponentialRampToValueAtTime(220, t + 0.25); lp.connect(g); this.osc("sawtooth", mtof(m), t, t + dur + 0.2, lp); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * 1.3, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.15); }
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
  private kick(t: number, v: number) { this.thump(125, 45, t, v * 0.55, 0.3); }
  private tom(f: number, t: number, v: number) { this.thump(f * 1.6, f, t, v * 0.48, 0.42); }
  private snare(t: number, v: number) { this.hit(t, v * 0.26, "bandpass", 1900, 0.16); this.thump(240, 170, t, v * 0.12, 0.08); }
  private clap(t: number, v: number) { for (let k = 0; k < 3; k++) this.hit(t + k * 0.011, v * 0.18, "bandpass", 1500, 0.09); }
  private hat(t: number, v: number) { this.hit(t, v, "highpass", 7500, 0.045); }
  private cym(t: number, v: number) { this.hit(t, v, "highpass", 5200, 1.4); }
  private shake(t: number, v: number) { this.hit(t, v, "bandpass", 6200, 0.06); }
  private cajon(t: number, v: number) { this.thump(190, 120, t, v * 0.3, 0.12); this.hit(t, v * 0.16, "bandpass", 2600, 0.07); }
  private wood(f: number, t: number, v: number) { this.thump(f * 1.3, f, t, v * 0.4, 0.06); }
  private chime(f: number, t: number, v: number) { const c = this.ctx!, g = c.createGain(); g.connect(this.out!); this.osc("sine", f, t, t + 1.2, g); this.pluckEnv(g, t, v, 1.1); }
}
