// Thunderback's music: a live cinematic band played through the site's sound engine (no music files), with its own
// sound in every city — stadium rock with crunchy power chords over the Sunset Harbor and the Maple Suburbs, synth-rock
// with arps and gated chords in Neon Downtown, the Tropic Resort and Skyline Metro, taiko ensembles and a breathy bamboo
// flute in Sakura Heights, a brass march with snare rolls in Dune City and Frostpeak Town, marimba and log drums in Canopy
// Port, and chugging metal with double kicks in Red Canyon, the Ashfall Foundry and the Vexcorp Citadel. Every stage and
// sector is seeded with its own riff (a phrase that answers itself), chords, key and tempo, so the music changes at every
// sector; rampages play driving, army fights hotter, titans hottest with choir, risers and crashes, and the home screen a
// calm take. Guitars sit left and right, brass and choir spread wide.
import { audio } from "@/lib/audio";
import { isPhone } from "@/lib/perf";
import type { Band } from "./data";

export type Scale = "major" | "minor" | "dorian" | "phryg";
export interface Tune { band: Band; scale: Scale; bpm: number; root: number; seed: number; heat: 0 | 1 | 2 | 3 }
const SCALES: Record<Scale, number[]> = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phryg: [0, 1, 3, 5, 7, 8, 10] };
type Lead = "guitar" | "synth" | "flute" | "brass" | "marimba";
type Kit = "rock" | "synth" | "taiko" | "march" | "tribal" | "metal";
interface Def { lead: Lead; chords: "power" | "gated" | "strings" | "stabs" | "marimba" | "chug"; kit: Kit; arp: boolean; busy: number; swing: number }
const DEF: Record<Band, Def> = {
  rock: { lead: "guitar", chords: "power", kit: "rock", arp: false, busy: 0.55, swing: 0 },
  synth: { lead: "synth", chords: "gated", kit: "synth", arp: true, busy: 0.5, swing: 0 },
  taiko: { lead: "flute", chords: "strings", kit: "taiko", arp: false, busy: 0.45, swing: 0.04 },
  brass: { lead: "brass", chords: "stabs", kit: "march", arp: false, busy: 0.5, swing: 0 },
  tribal: { lead: "marimba", chords: "marimba", kit: "tribal", arp: true, busy: 0.6, swing: 0.08 },
  metal: { lead: "guitar", chords: "chug", kit: "metal", arp: false, busy: 0.5, swing: 0 },
};
const PROGS = [[0, 5, 3, 4], [0, 3, 4, 3], [0, 6, 5, 4], [5, 3, 0, 4], [0, 4, 5, 3], [0, 2, 5, 4], [0, 5, 6, 4]];
const rngOf = (seed: number) => { let s = seed % 2147483647 || 3; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; };
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class ThunderMusic {
  private ctx: AudioContext | null = null; private out: GainNode | null = null; private busL: GainNode | null = null; private busR: GainNode | null = null; private wide: GainNode | null = null;
  private rev: GainNode | null = null; private delay: DelayNode | null = null;
  private timer = 0; private next = 0; private step = 0; private sps = 0.12; private tune: Tune | null = null; private key = "";
  private def: Def = DEF.rock; private sc: number[] = SCALES.major; private root = 52; private prog: number[] = [0, 5, 3, 4];
  private riff: (number | null)[] = []; private riff2: (number | null)[] = []; private chug: boolean[] = []; private arpPat: number[] = [];
  private noise: AudioBuffer | null = null; private curve: Float32Array | null = null; private lite = false; private flip = false;
  play(t: Tune) {
    const key = `${t.band}|${t.seed}|${t.heat}`;
    if (key === this.key && this.timer) return;
    const same = this.tune && this.tune.band === t.band && this.tune.seed === t.seed;
    this.tune = t; this.key = key; this.def = DEF[t.band]; this.sc = SCALES[t.scale]; this.root = t.root;
    const r = rngOf(t.seed * 37 + 11);
    this.prog = PROGS[Math.floor(r() * PROGS.length)];
    this.sps = 60 / (t.bpm * (t.heat === 0 ? 0.9 : t.heat === 3 ? 1.05 : 1)) / 4;
    // the riff: 16 steps walking the scale, with long notes at phrase ends; the answer climbs at its end
    this.riff = []; let deg = Math.floor(r() * 4) + 2;
    for (let i = 0; i < 16; i++) { if (i === 0 || (r() < this.def.busy && i % 4 !== 3)) { deg += Math.floor(r() * 5) - 2; deg = Math.max(0, Math.min(9, deg)); this.riff.push(deg); } else this.riff.push(null); }
    this.riff2 = this.riff.map((d, i) => (d === null ? null : i >= 10 ? d + 2 : d));
    this.chug = Array.from({ length: 16 }, (_, i) => i % 4 === 0 || r() < 0.45);
    this.arpPat = Array.from({ length: 8 }, () => [0, 2, 4, 7, 4, 9, 2, 4][Math.floor(r() * 8)]);
    if (!same || !this.timer) this.start();
  }
  private start() {
    const c = audio.ensure(); if (!c) return; this.ctx = c;
    const dest = audio.musicOut; if (!dest) return;
    this.lite = isPhone();
    this.stop(0.05, true);
    this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(dest); this.out.gain.linearRampToValueAtTime(0.5, c.currentTime + 0.8);
    this.busL = c.createGain(); this.busR = c.createGain(); this.wide = c.createGain();
    const pl = c.createStereoPanner(), pr = c.createStereoPanner(); pl.pan.value = -0.6; pr.pan.value = 0.6;
    this.busL.connect(pl); pl.connect(this.out); this.busR.connect(pr); pr.connect(this.out);
    // "wide": a short delay on one side for brass, choir and strings
    const wl = c.createStereoPanner(), wr = c.createStereoPanner(), wd = c.createDelay(0.05); wl.pan.value = -0.8; wr.pan.value = 0.8; wd.delayTime.value = 0.018;
    this.wide.connect(wl); wl.connect(this.out); this.wide.connect(wd); wd.connect(wr); wr.connect(this.out);
    const ro = audio.reverbOut; this.rev = c.createGain(); this.rev.gain.value = this.lite ? 0 : 0.3; this.out.connect(this.rev); if (ro) this.rev.connect(ro);
    this.delay = c.createDelay(1.5); this.delay.delayTime.value = this.sps * 3; const fb = c.createGain(); fb.gain.value = 0.28; const dg = c.createGain(); dg.gain.value = this.lite ? 0 : 0.3;
    this.delay.connect(fb); fb.connect(this.delay); this.delay.connect(dg); dg.connect(this.out);
    if (!this.noise) { const nb = c.createBuffer(1, c.sampleRate, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = nb; }
    if (!this.curve) { const n = 1024, cv = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; cv[i] = Math.tanh(x * 5) * 0.8; } this.curve = cv; }
    this.step = 0; this.next = c.currentTime + 0.1;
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
    while (this.next < c.currentTime + 0.2) { const sw = this.step % 2 ? this.def.swing * this.sps : 0; this.tick(this.step, this.next + sw); this.next += this.sps; this.step++; }
  }
  private note(deg: number, oct = 0) { const sc = this.sc, L = sc.length, o = Math.floor(deg / L); return this.root + sc[((deg % L) + L) % L] + 12 * (o + oct); }
  private tick(i: number, t: number) {
    const d = this.def, heat = this.tune?.heat ?? 1, s = i % 16, bar = Math.floor(i / 16), phrase = bar % 8, N = this.sps;
    const chord = this.prog[bar % 4], croot = this.note(chord, -1);
    this.drums(d.kit, s, bar, t, heat);
    // bass
    if (heat === 0) { if (s === 0) this.bass(croot, t, N * 8, 0.12); }
    else if (d.kit === "metal" || d.kit === "rock") { if (this.chug[s] || s % 4 === 0) this.bass(croot, t, N * 0.9, 0.14); }
    else if (d.kit === "taiko") { if (s === 0 || s === 10) this.bass(croot, t, N * 4, 0.14); }
    else if (s % 2 === 0) this.bass(croot + (s === 14 ? 7 : 0), t, N * 1.6, 0.13);
    // chords
    const cn = [this.note(chord, 0), this.note(chord + 2, 0), this.note(chord + 4, 0)];
    switch (d.chords) {
      case "power": if (heat >= 1 && (s === 0 || s === 6 || s === 10)) this.power(this.note(chord, -1), t, N * (s === 0 ? 5.5 : 3.5), heat >= 2 ? 0.07 : 0.055); else if (heat === 0 && s === 0) this.strings(cn, t, N * 16, 0.035); break;
      case "chug": if (heat >= 1 && this.chug[s]) this.power(this.note(chord, -1), t, N * 0.7, 0.06, true); if (heat >= 2 && s === 0) this.choir(cn, t, N * 16, 0.03); else if (heat === 0 && s === 0) this.strings(cn, t, N * 16, 0.035); break;
      case "gated": if (s % 2 === 0 && heat >= 1) this.synthChord(cn, t, N * 0.8, 0.03); else if (heat === 0 && s === 0) this.strings(cn, t, N * 16, 0.035); break;
      case "strings": if (s === 0) this.strings(cn, t, N * 16, heat === 0 ? 0.04 : 0.045); break;
      case "stabs": if (heat >= 1 && (s === 0 || s === 3 || s === 8 || (heat >= 2 && s === 11))) this.brassChord(cn, t, N * 1.4, 0.05); if (s === 0) this.strings(cn, t, N * 16, 0.028); break;
      case "marimba": if (s % 2 === 0) this.marimba(cn[(s >> 1) % 3] + 12, t, 0.06, this.flip ? this.busL : this.busR); break;
    }
    if (heat === 3 && s === 0 && !this.lite) this.choir(cn, t, N * 16, 0.035);
    // arp
    if (d.arp && heat >= 1) { const a = this.arpPat[(i >> (heat >= 2 ? 0 : 1)) % 8]; if (s % 2 === 0 || heat >= 2) this.synthLead(this.note(chord + a, 1), t, N * 0.8, 0.032, (i >> 1) % 2 ? this.busL : this.busR, true); }
    // lead riff: rests on alternate phrases when calm
    const rest = heat === 0 ? phrase % 2 === 1 : heat === 1 && phrase >= 6;
    if (!rest) {
      const th = phrase === 2 || phrase === 6 ? this.riff2 : this.riff, deg = th[s];
      if (deg !== null) {
        const len = th[(s + 1) % 16] === null ? N * 1.9 : N * 0.95, bus = this.flip ? this.busL : this.busR, m = this.note(deg + (chord % 3), d.lead === "brass" ? 0 : 1);
        const v = heat === 3 ? 0.085 : 0.07;
        switch (d.lead) {
          case "guitar": this.guitarLead(m, t, len, v * 0.8, bus); break;
          case "synth": this.synthLead(m, t, len, v * 0.8, bus, false); break;
          case "flute": this.flute(m, t, len, v, bus); break;
          case "brass": this.brassLead(m, t, len, v * 0.9); break;
          case "marimba": this.marimba(m, t, v * 1.1, bus); break;
        }
        if (s % 4 === 0) this.flip = !this.flip;
      }
    }
    if (heat === 3 && bar % 4 === 3 && s === 0) this.riser(t, N * 16);
    if (heat >= 2 && bar % 4 === 0 && s === 0) this.crash(t);
  }
  private drums(kit: Kit, s: number, bar: number, t: number, heat: number) {
    const v = heat === 0 ? 0.45 : heat === 3 ? 1.1 : 0.85;
    const kick = (x: number) => this.thump(120, 40, t, x * 0.6, 0.3);
    const snare = (x: number) => { this.hit(t, x * 0.24, "bandpass", 1800, 0.17); this.thump(210, 150, t, x * 0.12, 0.08); };
    const hat = (x: number, open = false) => this.hit(t, x * 0.06, "highpass", 8000, open ? 0.2 : 0.04, s % 4 === 2 ? this.busL : this.busR);
    const taiko = (f: number, x: number) => { this.thump(f * 1.6, f, t, x * 0.6, 0.45, this.flip ? this.busL : this.busR); this.hit(t, x * 0.08, "bandpass", f * 5, 0.05); };
    const tom = (f: number, x: number) => this.thump(f * 1.5, f, t, x * 0.4, 0.3, s % 2 ? this.busL : this.busR);
    if (heat === 0) { if (kit === "taiko" ? s === 0 || s === 8 : s === 0) { if (kit === "taiko") taiko(70, v); else kick(v); } if (s % 4 === 2) hat(v * 0.6); return; }
    switch (kit) {
      case "rock": if (s === 0 || s === 8 || (s === 10 && bar % 2)) kick(v); if (s === 4 || s === 12) snare(v); if (s % 2 === 0) hat(v * 0.8, s === 14); if (heat >= 2 && s === 15 && bar % 2) snare(v * 0.5); break;
      case "synth": if (s % 4 === 0) kick(v); if (s === 4 || s === 12) { snare(v * 0.8); this.hit(t, v * 0.12, "bandpass", 1300, 0.12); } if (s % 2 === 1) hat(v * 0.8); break;
      case "taiko": if (s === 0 || s === 6 || s === 10) taiko(65, v); if (s === 4 || s === 12) taiko(110, v * 0.7); if (heat >= 2 && s % 2 === 1) this.hit(t, v * 0.06, "bandpass", 2600, 0.04); if (s === 14 && bar % 2) taiko(90, v * 0.8); break;
      case "march": if (s === 0 || s === 8) kick(v); if (s === 4 || s === 12) snare(v); if (s % 2 === 1 || (heat >= 2 && s >= 13)) this.hit(t, v * 0.1, "bandpass", 2200, 0.05); if (s % 4 === 0) this.hit(t, v * 0.04, "highpass", 7000, 0.3); break;
      case "tribal": if (s === 0 || s === 7 || s === 10) kick(v); if (s % 3 === 0) tom(120 + (s % 6) * 20, v * 0.7); if (s % 2 === 1) this.hit(t, v * 0.07, "bandpass", 4000, 0.03); if (s === 12) tom(180, v * 0.8); break;
      case "metal": if (heat >= 2 ? s % 2 === 0 || s % 4 === 3 : s % 4 === 0 || s === 6 || s === 7) kick(v * 0.9); if (s === 4 || s === 12) snare(v * 1.1); if (s % 2 === 0) hat(v * 0.7); break;
    }
  }
  private env(g: GainNode, t: number, a: number, peak: number, dur: number, rel = 0.08) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + Math.max(a, dur)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel); }
  private osc(type: OscillatorType, f: number, t: number, end: number, to: AudioNode, det = 0) { const o = this.ctx!.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(to); o.start(t); o.stop(end); return o; }
  private dist(to: AudioNode) { const ws = this.ctx!.createWaveShaper(); ws.curve = this.curve as Float32Array<ArrayBuffer>; ws.oversample = this.lite ? "none" : "2x"; ws.connect(to); return ws; }
  private power(m: number, t: number, dur: number, vol: number, mute = false) {
    // double-tracked: one take hard left, a slightly detuned one hard right (one centred take on phones)
    const c = this.ctx!, end = t + dur + 0.2, sides: [GainNode | null, number][] = this.lite ? [[null, 0]] : [[this.busL, -7], [this.busR, 7]];
    for (const [bus, det] of sides) {
      const g = c.createGain(), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = mute ? 1300 : 2800; lp.connect(g); g.connect(bus ?? this.out!);
      const d = this.dist(lp);
      this.osc("sawtooth", mtof(m), t, end, d, det); this.osc("sawtooth", mtof(m + 7), t, end, d, -det); this.osc("sawtooth", mtof(m + 12), t, end, d, det * 0.5);
      this.env(g, t, 0.004, vol * (this.lite ? 1.3 : 1), mute ? dur * 0.6 : dur, mute ? 0.04 : 0.12);
    }
  }
  private guitarLead(m: number, t: number, dur: number, vol: number, bus: GainNode | null) {
    const c = this.ctx!, g = c.createGain(), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 3400; lp.connect(g); g.connect(bus ?? this.out!); if (this.delay) g.connect(this.delay);
    const d = this.dist(lp), end = t + dur + 0.25, o = this.osc("sawtooth", mtof(m), t, end, d);
    const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 5.5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(mtof(m) * 0.012, t + dur); l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(end);
    this.env(g, t, 0.01, vol * 0.6, dur);
  }
  private synthLead(m: number, t: number, dur: number, vol: number, bus: GainNode | null, arp: boolean) {
    const c = this.ctx!, g = c.createGain(), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.connect(g); g.connect(bus ?? this.out!); if (!arp && this.delay) g.connect(this.delay);
    const end = t + dur + 0.25;
    if (arp) { this.osc("square", mtof(m), t, end, lp); lp.frequency.setValueAtTime(5000, t); lp.frequency.exponentialRampToValueAtTime(600, t + 0.15); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(0.4, dur + 0.15)); return; }
    for (const det of this.lite ? [-8, 8] : [-14, 0, 14]) this.osc("sawtooth", mtof(m), t, end, lp, det);
    lp.frequency.value = 3800; this.env(g, t, 0.02, vol * (this.lite ? 0.45 : 0.32), dur);
  }
  private flute(m: number, t: number, dur: number, vol: number, bus: GainNode | null) {
    const c = this.ctx!, g = c.createGain(), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 5000; lp.connect(g); g.connect(bus ?? this.out!); if (this.delay) g.connect(this.delay);
    const end = t + dur + 0.3, o = this.osc("sine", mtof(m), t, end, lp); this.osc("triangle", mtof(m) * 2, t, end, lp).detune.value = 3;
    const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 5; lg.gain.value = mtof(m) * 0.01; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(end);
    // breath
    if (this.noise) { const s = c.createBufferSource(); s.buffer = this.noise; const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = mtof(m) * 2; bp.Q.value = 4; const bg = c.createGain(); bg.gain.value = vol * 0.4; s.connect(bp); bp.connect(bg); bg.connect(g); s.start(t, Math.random() * 0.5); s.stop(end); }
    this.env(g, t, 0.06, vol * 0.75, dur, 0.15);
  }
  private brassLead(m: number, t: number, dur: number, vol: number) {
    const c = this.ctx!, g = c.createGain(), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.connect(g); g.connect(this.wide ?? this.out!);
    const end = t + dur + 0.2; this.osc("sawtooth", mtof(m), t, end, lp); this.osc("sawtooth", mtof(m), t, end, lp, -9); this.osc("sawtooth", mtof(m - 12), t, end, lp, 4);
    lp.frequency.setValueAtTime(700, t); lp.frequency.linearRampToValueAtTime(2800, t + 0.07); lp.frequency.linearRampToValueAtTime(1800, t + dur);
    this.env(g, t, 0.03, vol * 0.55, dur);
  }
  private brassChord(ms: number[], t: number, dur: number, vol: number) { for (const m of ms) this.brassLead(m, t, dur, vol * 0.7); }
  private marimba(m: number, t: number, vol: number, bus: GainNode | null) {
    const c = this.ctx!, g = c.createGain(); g.connect(bus ?? this.out!);
    this.osc("sine", mtof(m), t, t + 0.6, g); const g2 = c.createGain(); g2.gain.value = 0.3; g2.connect(g); this.osc("sine", mtof(m) * 4, t, t + 0.2, g2);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
  }
  private strings(ms: number[], t: number, dur: number, vol: number) {
    if (this.lite && vol < 0.03) return;
    const c = this.ctx!, g = c.createGain(), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1800; lp.connect(g); g.connect(this.wide ?? this.out!);
    const end = t + dur + 0.6;
    ms.forEach((m, k) => { this.osc("sawtooth", mtof(m), t, end, lp, k % 2 ? 6 : -6); if (!this.lite) this.osc("sawtooth", mtof(m + 12), t, end, lp, k % 2 ? -4 : 4); });
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.3); g.gain.setValueAtTime(vol, t + dur * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.5);
  }
  private synthChord(ms: number[], t: number, dur: number, vol: number) {
    const c = this.ctx!, g = c.createGain(), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2400; lp.connect(g); g.connect(this.wide ?? this.out!);
    for (const m of ms) this.osc("sawtooth", mtof(m), t, t + dur + 0.1, lp, 7);
    this.env(g, t, 0.005, vol, dur * 0.7, 0.03);
  }
  private choir(ms: number[], t: number, dur: number, vol: number) {
    if (this.lite) return;
    const c = this.ctx!, g = c.createGain(); g.connect(this.wide ?? this.out!);
    const f1 = c.createBiquadFilter(), f2 = c.createBiquadFilter(); f1.type = "bandpass"; f1.frequency.value = 650; f1.Q.value = 5; f2.type = "bandpass"; f2.frequency.value = 1100; f2.Q.value = 6;
    f1.connect(g); f2.connect(g);
    const end = t + dur + 0.6;
    for (const m of ms) for (const det of [-8, 8]) { const o = this.osc("sawtooth", mtof(m), t, end, f1, det); o.connect(f2); }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * 2.4, t + dur * 0.35); g.gain.setValueAtTime(vol * 2.4, t + dur * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.5);
  }
  private bass(m: number, t: number, dur: number, vol: number) {
    const c = this.ctx!, g = c.createGain(), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 700; lp.connect(g); g.connect(this.out!);
    const end = t + dur + 0.1; this.osc("sawtooth", mtof(m), t, end, lp); this.osc("sine", mtof(m) / 2, t, end, g);
    this.env(g, t, 0.006, vol, dur * 0.85, 0.06);
  }
  private hit(t: number, vol: number, type: BiquadFilterType, f: number, dur: number, bus: GainNode | null = null) {
    const c = this.ctx!; if (!this.noise) return;
    const s = c.createBufferSource(); s.buffer = this.noise; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; const g = c.createGain();
    s.connect(fl); fl.connect(g); g.connect(bus ?? this.out!);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  private thump(f0: number, f1: number, t: number, vol: number, dur: number, bus: GainNode | null = null) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.5);
    o.connect(g); g.connect(bus ?? this.out!); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.start(t); o.stop(t + dur + 0.05);
  }
  private crash(t: number) { this.hit(t, 0.13, "highpass", 5000, 1.4, this.wide); this.thump(90, 40, t, 0.4, 0.5); }
  private riser(t: number, dur: number) {
    if (this.lite || !this.noise) return;
    const c = this.ctx!, s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const fl = c.createBiquadFilter(); fl.type = "bandpass"; fl.Q.value = 3; fl.frequency.setValueAtTime(300, t); fl.frequency.exponentialRampToValueAtTime(6000, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.06, t + dur); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.05);
    s.connect(fl); fl.connect(g); g.connect(this.out!); s.start(t); s.stop(t + dur + 0.1);
  }
}
