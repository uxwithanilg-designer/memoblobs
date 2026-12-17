// Vaultstrike's music: an electronic band played live through the site's sound engine (no music files), with its own
// style in every world — bright chiptune over a four-on-the-floor in the Skyblock Meadows; a synthwave drive with gated
// pads and a big saw lead in Neon Grid City; bubblegum pop plucks over claps on the Sugarcloud Isles; airy trance bells
// and a supersaw under the aurora on Frostbyte Peaks; distorted industrial stomps in the Magma Forge; a desert trance
// with a snake-charmer lead in the Data Dunes; tribal house toms in the Canopy Ruins; a slow dub with an echoing skank
// in the Coral Abyss; spacey arps and a rolling bass in Cyber Orbit; spooky electro-swing in the Haunted Hollow; glassy
// IDM bells in the Crystal Caverns; and fast drum & bass in the Overclock Citadel. Every stage and sector is seeded with
// its own motif (a phrase that answers itself), chords, key and tempo, so the music changes at every checkpoint; runs
// play warm, arenas and holds hotter, bosses hottest with risers and crashes, and the home screen a calm take. Leads
// sit left and right, arps bounce across, pads spread wide.
import { audio } from "@/lib/audio";
import { isPhone } from "@/lib/perf";
import type { Band, Scale } from "./data";

export interface Tune { band: Band; scale: Scale; bpm: number; root: number; seed: number; heat: 0 | 1 | 2 | 3 }
const SCALES: Record<Scale, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], mixo: [0, 2, 4, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11],
  penta: [0, 2, 4, 7, 9, 12, 14], phryg: [0, 1, 3, 5, 7, 8, 10], harm: [0, 2, 3, 5, 7, 8, 11],
};
type Lead = "square" | "saw" | "pluck" | "bell" | "supersaw" | "pulse" | "fm" | "whistle" | "brass" | "organ";
type Drums = "four" | "synth" | "pop" | "trance" | "industrial" | "desert" | "tribal" | "dub" | "space" | "swing" | "idm" | "dnb";
type BassK = "offbeat" | "rolling" | "sub" | "walk" | "acid" | "reese";
interface Def { lead: Lead; lead2: Lead; arp: Lead | null; bass: BassK; pad: boolean; drums: Drums; swing: number; busy: number; half?: boolean }
const DEF: Record<Band, Def> = {
  chip: { lead: "square", lead2: "pulse", arp: "square", bass: "offbeat", pad: false, drums: "four", swing: 0, busy: 0.6 },
  synthwave: { lead: "saw", lead2: "supersaw", arp: "pluck", bass: "rolling", pad: true, drums: "synth", swing: 0, busy: 0.45 },
  bubblegum: { lead: "pluck", lead2: "bell", arp: "pluck", bass: "offbeat", pad: true, drums: "pop", swing: 0.08, busy: 0.6 },
  aurora: { lead: "supersaw", lead2: "bell", arp: "bell", bass: "rolling", pad: true, drums: "trance", swing: 0, busy: 0.45 },
  industrial: { lead: "saw", lead2: "fm", arp: null, bass: "acid", pad: false, drums: "industrial", swing: 0, busy: 0.4 },
  desert: { lead: "whistle", lead2: "fm", arp: "pluck", bass: "rolling", pad: true, drums: "desert", swing: 0.05, busy: 0.6 },
  tribal: { lead: "pluck", lead2: "whistle", arp: "bell", bass: "sub", pad: false, drums: "tribal", swing: 0.1, busy: 0.55 },
  dub: { lead: "organ", lead2: "pluck", arp: null, bass: "sub", pad: true, drums: "dub", swing: 0.12, busy: 0.4, half: true },
  space: { lead: "fm", lead2: "supersaw", arp: "pluck", bass: "rolling", pad: true, drums: "space", swing: 0, busy: 0.5 },
  swing: { lead: "brass", lead2: "organ", arp: null, bass: "walk", pad: false, drums: "swing", swing: 0.22, busy: 0.6 },
  glass: { lead: "bell", lead2: "fm", arp: "bell", bass: "sub", pad: true, drums: "idm", swing: 0.04, busy: 0.5 },
  dnb: { lead: "supersaw", lead2: "saw", arp: "pluck", bass: "reese", pad: true, drums: "dnb", swing: 0, busy: 0.5, half: true },
};
const PROGS = [[0, 5, 3, 4], [0, 3, 5, 4], [5, 3, 0, 4], [0, 4, 5, 3], [0, 6, 5, 4], [3, 4, 0, 0], [0, 2, 3, 4], [5, 4, 3, 4]];
const rngOf = (seed: number) => { let s = seed % 2147483647 || 3; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; };
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class VaultMusic {
  private ctx: AudioContext | null = null; private out: GainNode | null = null; private busL: GainNode | null = null; private busR: GainNode | null = null;
  private rev: GainNode | null = null; private delay: DelayNode | null = null; private fb: GainNode | null = null;
  private timer = 0; private next = 0; private step = 0; private sps = 0.12; private tune: Tune | null = null; private key = "";
  private def: Def = DEF.chip; private sc: number[] = SCALES.major; private root = 60; private prog: number[] = [0, 5, 3, 4];
  private theme: (number | null)[] = []; private theme2: (number | null)[] = []; private arpPat: number[] = []; private noise: AudioBuffer | null = null; private lite = false; private flip = false;
  /** start or change the music; the same tune keeps playing */
  play(t: Tune) {
    const key = `${t.band}|${t.seed}|${t.heat}`;
    if (key === this.key && this.timer) return;
    const same = this.tune && this.tune.band === t.band && this.tune.seed === t.seed;
    this.tune = t; this.key = key;
    this.def = DEF[t.band]; this.sc = SCALES[t.scale]; this.root = t.root;
    const r = rngOf(t.seed * 31 + 7);
    this.prog = PROGS[Math.floor(r() * PROGS.length)];
    const bpm = t.bpm * (t.heat === 0 ? 0.92 : t.heat === 3 ? 1.04 : 1);
    this.sps = 60 / bpm / 4;
    // a motif of 16 steps: rhythm from the band's busyness, notes walking the scale; the answer bends its ending
    this.theme = []; let deg = Math.floor(r() * 5);
    for (let i = 0; i < 16; i++) { if (r() < this.def.busy || i === 0) { deg += Math.floor(r() * 5) - 2; deg = Math.max(-2, Math.min(9, deg)); this.theme.push(deg); } else this.theme.push(null); }
    this.theme2 = this.theme.map((d, i) => (d === null ? null : i >= 12 ? d + (i % 2 ? 2 : -1) : d));
    this.arpPat = Array.from({ length: 8 }, () => [0, 2, 4, 7, 4, 2, 9, 4][Math.floor(r() * 8)]);
    if (!same || !this.timer) this.start();
  }
  private start() {
    const c = audio.ensure(); if (!c) return; this.ctx = c;
    const dest = audio.musicOut; if (!dest) return;
    this.lite = isPhone();
    this.stop(0.05, true);
    this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(dest); this.out.gain.linearRampToValueAtTime(0.5, c.currentTime + 0.6);
    this.busL = c.createGain(); this.busR = c.createGain();
    const pl = c.createStereoPanner(), pr = c.createStereoPanner(); pl.pan.value = -0.55; pr.pan.value = 0.55;
    this.busL.connect(pl); pl.connect(this.out); this.busR.connect(pr); pr.connect(this.out);
    const ro = audio.reverbOut; this.rev = c.createGain(); this.rev.gain.value = this.lite ? 0 : 0.28; this.out.connect(this.rev); if (ro) this.rev.connect(ro);
    // a tempo-synced echo for leads (dub gets a long one)
    this.delay = c.createDelay(1.5); this.delay.delayTime.value = this.sps * (this.def.drums === "dub" ? 6 : 3); this.fb = c.createGain(); this.fb.gain.value = this.def.drums === "dub" ? 0.5 : 0.3;
    const dg = c.createGain(); dg.gain.value = this.lite ? 0 : 0.35; this.delay.connect(this.fb); this.fb.connect(this.delay); this.delay.connect(dg); dg.connect(this.out);
    if (!this.noise) { const nb = c.createBuffer(1, c.sampleRate, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = nb; }
    this.step = 0; this.next = c.currentTime + 0.08;
    this.timer = window.setInterval(() => this.schedule(), 50);
  }
  stop(fade = 0.5, keep = false) {
    if (this.timer) { clearInterval(this.timer); this.timer = 0; }
    const o = this.out, c = this.ctx;
    if (o && c) { try { o.gain.cancelScheduledValues(c.currentTime); o.gain.setTargetAtTime(0, c.currentTime, fade / 3); } catch { /* closed */ } window.setTimeout(() => { try { o.disconnect(); } catch { /* gone */ } }, fade * 1000 + 400); }
    this.out = null; if (!keep) this.key = "";
  }
  pause() { const t = this.tune; this.stop(0.2); this.tune = t; }
  resume() { if (this.tune) { const t = this.tune; this.key = ""; this.play(t); } }
  dispose() { this.stop(0.2); this.tune = null; }

  private schedule() {
    const c = this.ctx; if (!c || !this.out) return;
    while (this.next < c.currentTime + 0.2) {
      const sw = this.step % 2 ? this.def.swing * this.sps : 0;
      this.tick(this.step, this.next + sw);
      this.next += this.sps; this.step++;
    }
  }
  private note(deg: number, oct = 0) { const sc = this.sc, L = sc.length, o = Math.floor(deg / L); return this.root + sc[((deg % L) + L) % L] + 12 * (o + oct); }
  private tick(i: number, t: number) {
    const d = this.def, heat = this.tune?.heat ?? 1, s = i % 16, bar = Math.floor(i / 16), phrase = bar % 8;
    const chord = this.prog[bar % 4], croot = this.note(chord, -1), third = this.note(chord + 2, 0), fifth = this.note(chord + 4, 0);
    const N = this.sps;
    // drums
    this.drums(d.drums, s, bar, t, heat);
    // bass
    if (heat > 0 || s % 8 === 0) this.bass(d.bass, s, t, croot, heat, N);
    // pads on chord changes
    if (d.pad && s === 0 && !this.lite) this.padChord([this.note(chord, 0), third, fifth], t, N * 16, heat === 0 ? 0.05 : 0.04);
    // arps
    if (d.arp && heat >= 1 && (s % 2 === 0 || heat >= 2)) { const a = this.arpPat[(i >> (heat >= 2 ? 0 : 1)) % 8]; this.voice(d.arp, this.note(chord + a, 1), t, N * 0.9, heat >= 2 ? 0.045 : 0.035, (i >> 1) % 2 ? this.busL : this.busR, true); }
    // lead: the motif on the A sections, the answer on B, rests every other phrase when calm
    const rest = heat === 0 ? phrase % 2 === 1 : heat === 1 && phrase === 7;
    if (!rest) {
      const th = phrase === 2 || phrase === 6 ? this.theme2 : this.theme, deg = th[s];
      if (deg !== null) {
        const lead = phrase >= 4 && heat >= 2 ? d.lead2 : d.lead, len = th[(s + 1) % 16] === null ? N * 1.8 : N * 0.95;
        this.voice(lead, this.note(deg + chord % 3, d.lead === "organ" || d.lead === "brass" ? 0 : 1), t, len, heat === 3 ? 0.085 : 0.07, this.flip ? this.busL : this.busR, false, true);
        if (s % 4 === 0) this.flip = !this.flip;
      }
    }
    // a riser into every fourth bar of a boss, and a crash after
    if (heat === 3 && bar % 4 === 3 && s === 0) this.riser(t, N * 16);
    if (heat >= 2 && bar % 4 === 0 && s === 0) this.hit(t, 0.12, "highpass", 6000, 1.2);
  }
  private drums(kind: Drums, s: number, bar: number, t: number, heat: number) {
    const v = heat === 0 ? 0.5 : heat === 3 ? 1.1 : 0.85, half = this.def.half;
    const kick = (x: number) => this.thump(130, 42, t, x * 0.6, 0.32);
    const snare = (x: number) => { this.hit(t, x * 0.22, "bandpass", 1900, 0.16); this.thump(220, 160, t, x * 0.1, 0.08); };
    const clap = (x: number) => { for (let k = 0; k < 3; k++) this.hit(t + k * 0.01, x * 0.16, "bandpass", 1500, 0.1); };
    const hat = (x: number, open = false) => this.hit(t, x * 0.07, "highpass", 8000, open ? 0.18 : 0.04, s % 4 === 2 ? this.busL : this.busR);
    const tom = (f: number, x: number) => this.thump(f * 1.5, f, t, x * 0.4, 0.35, this.flip ? this.busL : this.busR);
    if (heat === 0 && kind !== "dub") { if (s === 0) kick(v); if (s % 4 === 2) hat(v * 0.7); return; }
    switch (kind) {
      case "four": case "pop": case "trance": case "space": case "synth":
        if (s % 4 === 0) kick(v);
        if (s === 4 || s === 12) { if (kind === "pop") clap(v); else snare(v); }
        if (kind === "trance" || kind === "space") { if (s % 4 === 2) hat(v, true); } else if (s % 2 === 1) hat(v * 0.8);
        if (heat >= 2 && s % 2 === 0) hat(v * 0.5);
        if (kind === "synth" && s === 14 && bar % 2) snare(v * 0.6);
        break;
      case "industrial": if (s % 4 === 0 || s === 7) kick(v * 1.1); if (s === 4 || s === 12) { snare(v * 1.2); this.hit(t, v * 0.12, "lowpass", 900, 0.2); } if (s % 2 === 1) hat(v * 0.6); if (s === 15) this.hit(t, v * 0.2, "bandpass", 400, 0.1); break;
      case "desert": if (s === 0 || s === 10) kick(v); if (s === 4 || s === 12) clap(v); if (s % 2 === 1) this.hit(t, v * 0.08, "bandpass", 3000, 0.06); if (s === 6 || s === 7 || s === 14) tom(140, v * 0.6); break;
      case "tribal": if (s % 4 === 0) kick(v); if (s % 3 === 0) tom(110 + (s % 6) * 15, v * 0.7); if (s % 2 === 1) hat(v * 0.6); if (s === 12) clap(v * 0.8); break;
      case "dub": if (s === 8) { kick(v); snare(v * 0.9); } if (s % 4 === 2) hat(v * 0.6); if (s === 4 || s === 12) this.hit(t, v * 0.1, "bandpass", 2400, 0.05); break;
      case "swing": if (s === 0 || s === 8) kick(v); if (s === 4 || s === 12) { snare(v * 0.8); clap(v * 0.4); } if (s % 4 === 0 || s % 4 === 3) this.hit(t, v * 0.05, "highpass", 7000, 0.12); break;
      case "idm": if (s === 0 || s === 6 || (s === 11 && bar % 2)) kick(v); if (s === 4 || s === 13) snare(v * 0.8); if (s % 3 === 0) hat(v * 0.6); if (s === 15) this.hit(t, v * 0.06, "highpass", 9000, 0.02); break;
      case "dnb": { const hs = half ? s : s; if (hs === 0 || hs === 10) kick(v); if (hs === 4 || hs === 12) snare(v * 1.1); if (s % 2 === 0) hat(v * 0.7); if (s === 7 && bar % 2) snare(v * 0.4); break; }
    }
  }
  private bass(kind: BassK, s: number, t: number, root: number, heat: number, N: number) {
    const v = heat === 3 ? 0.17 : 0.14;
    switch (kind) {
      case "offbeat": if (s % 4 === 2) this.bassNote(root, t, N * 1.5, v, "square"); break;
      case "rolling": if (s % 2 === 0 || heat >= 2) this.bassNote(root + (s % 8 === 6 ? 12 : 0), t, N * 0.9, v, "saw"); break;
      case "sub": if (s === 0 || s === 6 || s === 10) this.bassNote(root, t, N * 3, v * 1.2, "sine"); break;
      case "walk": if (s % 4 === 0) this.bassNote(root + [0, 4, 7, 9][(s / 4) | 0], t, N * 3.5, v, "tri"); break;
      case "acid": if (s % 2 === 0 || s === 3) this.bassNote(root + (s === 3 || s === 11 ? 12 : 0), t, N * 0.8, v, "acid"); break;
      case "reese": if (s === 0 || s === 3 || s === 10) this.bassNote(root, t, N * (s === 10 ? 6 : 3), v * 1.1, "reese"); break;
    }
  }
  private env(g: GainNode, t: number, a: number, peak: number, dur: number, rel = 0.08) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + Math.max(a, dur)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel); }
  private osc(type: OscillatorType, f: number, t: number, end: number, to: AudioNode, det = 0) { const o = this.ctx!.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(to); o.start(t); o.stop(end); return o; }
  private voice(kind: Lead, m: number, t: number, dur: number, vol: number, bus: GainNode | null, arp = false, lead = false) {
    const c = this.ctx!, f = mtof(m), g = c.createGain(), lp = c.createBiquadFilter(); lp.type = "lowpass";
    g.connect(bus ?? this.out!); lp.connect(g);
    if (lead && this.delay && !arp) g.connect(this.delay);
    const end = t + dur + 0.25;
    switch (kind) {
      case "square": case "pulse": this.osc(kind === "square" ? "square" : "sawtooth", f, t, end, lp); if (kind === "pulse") this.osc("square", f * 2, t, end, lp, 5); lp.frequency.value = 3800; this.env(g, t, 0.004, vol * 0.7, dur * 0.8); break;
      case "saw": this.osc("sawtooth", f, t, end, lp); this.osc("sawtooth", f, t, end, lp, 9); lp.frequency.setValueAtTime(5000, t); lp.frequency.exponentialRampToValueAtTime(1200, t + dur); this.env(g, t, 0.01, vol * 0.6, dur); break;
      case "supersaw": for (const det of this.lite ? [-12, 12] : [-18, -7, 0, 7, 18]) this.osc("sawtooth", f, t, end, lp, det); lp.frequency.value = 4200; this.env(g, t, 0.02, vol * (this.lite ? 0.4 : 0.26), dur); break;
      case "pluck": this.osc("sawtooth", f, t, end, lp); lp.frequency.setValueAtTime(6000, t); lp.frequency.exponentialRampToValueAtTime(400, t + 0.18); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(0.5, dur + 0.2)); break;
      case "bell": { lp.frequency.value = 9000; this.osc("sine", f, t, end, lp); const m2 = c.createGain(); m2.gain.value = 0.4; m2.connect(lp); this.osc("sine", f * 2.76, t, end, m2); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.6); break; }
      case "fm": { const car = this.osc("sine", f, t, end, lp), mod = c.createOscillator(), mg = c.createGain(); mod.frequency.value = f * 2; mg.gain.setValueAtTime(f * 3, t); mg.gain.exponentialRampToValueAtTime(f * 0.3, t + dur); mod.connect(mg); mg.connect(car.frequency); mod.start(t); mod.stop(end); lp.frequency.value = 7000; this.env(g, t, 0.005, vol * 0.8, dur); break; }
      case "whistle": { const o = this.osc("sine", f, t, end, lp); const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 6; lg.gain.value = f * 0.012; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(end); this.osc("triangle", f * 2, t, end, lp); lp.frequency.value = 5000; this.env(g, t, 0.04, vol * 0.8, dur); break; }
      case "brass": this.osc("sawtooth", f, t, end, lp); this.osc("sawtooth", f, t, end, lp, -8); lp.frequency.setValueAtTime(800, t); lp.frequency.linearRampToValueAtTime(2600, t + 0.06); this.env(g, t, 0.03, vol * 0.65, dur); break;
      case "organ": for (const k of [1, 2, 3]) this.osc("sine", f * k, t, end, lp); lp.frequency.value = 4000; this.env(g, t, 0.01, vol * 0.45, dur * 0.7); break;
    }
  }
  private padChord(ms: number[], t: number, dur: number, vol: number) {
    const c = this.ctx!, g = c.createGain(), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1600; lp.connect(g); g.connect(this.out!);
    const end = t + dur + 0.5;
    ms.forEach((m, k) => { this.osc("sawtooth", mtof(m), t, end, lp, k % 2 ? 7 : -7); });
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.25); g.gain.setValueAtTime(vol, t + dur * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.4);
  }
  private bassNote(m: number, t: number, dur: number, vol: number, kind: "square" | "saw" | "sine" | "tri" | "acid" | "reese") {
    const c = this.ctx!, f = mtof(m), g = c.createGain(), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.connect(g); g.connect(this.out!);
    const end = t + dur + 0.1;
    if (kind === "reese") { this.osc("sawtooth", f, t, end, lp, -14); this.osc("sawtooth", f, t, end, lp, 14); lp.frequency.value = 700; }
    else if (kind === "acid") { this.osc("sawtooth", f, t, end, lp); lp.Q.value = 12; lp.frequency.setValueAtTime(2400, t); lp.frequency.exponentialRampToValueAtTime(260, t + dur); }
    else { this.osc(kind === "tri" ? "triangle" : kind === "sine" ? "sine" : kind === "square" ? "square" : "sawtooth", f, t, end, lp); lp.frequency.value = kind === "sine" ? 400 : 900; }
    if (kind !== "sine") this.osc("sine", f / 2, t, end, g);
    this.env(g, t, 0.006, vol, dur * 0.85, 0.06);
  }
  private hit(t: number, vol: number, type: BiquadFilterType, f: number, dur: number, bus: GainNode | null = null) {
    const c = this.ctx!; if (!this.noise) return;
    const s = c.createBufferSource(); s.buffer = this.noise; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; const g = c.createGain();
    s.connect(fl); fl.connect(g); g.connect(bus ?? this.out!);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  private thump(f0: number, f1: number, t: number, vol: number, dur: number, bus: GainNode | null = null) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.5);
    o.connect(g); g.connect(bus ?? this.out!);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.start(t); o.stop(t + dur + 0.05);
  }
  private riser(t: number, dur: number) {
    if (this.lite) return;
    const c = this.ctx!; if (!this.noise) return;
    const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const fl = c.createBiquadFilter(); fl.type = "bandpass"; fl.Q.value = 3; fl.frequency.setValueAtTime(300, t); fl.frequency.exponentialRampToValueAtTime(6000, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.06, t + dur); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.05);
    s.connect(fl); fl.connect(g); g.connect(this.out!); s.start(t); s.stop(t + dur + 0.1);
  }
}
