// Sunfang Run's music: an adventure band played live through the site's sound engine (no music files), with its own
// sound in every world: soaring horns, a choir and racing string ostinatos over taiko in the Cloudspire Ruins; marimba,
// kalimba and pan flute over congas and log drums in the Emerald Wilds; a tin whistle, harp and a low drone over frame
// drums and stomps on the Frostfang Peaks; an oud and a breathy ney over darbuka in the dunes; horns and organ over
// anvils and war drums in the caldera; kalimba and hammered dulcimer over island log drums at the lagoon; a harpsichord
// and organ waltz in 3/4 in the necropolis; celesta, harp and glassy pads over soft chimes in the crystal deeps; a
// trailer-style storm of strings, horns and hits in the citadel; koto and shakuhachi-like flute over festival taiko in
// the Blossom Kingdom; a dreamy 6/8 harp lullaby in Atlantis; and a full brass, choir and gong finale in the Sun Temple.
// Every stage and every leg is seeded with its own melody (a motif that answers itself, AABA), chords, key, tempo and
// lead, so the music changes at every shrine and never repeats; set pieces and ambushes play hotter, bosses hottest, the
// home screen a calm take. The band is spread across the stereo field (leads left and right, arps bouncing between them,
// pads wide) for a surround feel on headphones.
import { audio } from "@/lib/audio";
import { isPhone } from "@/lib/perf";
import type { Band, Scale } from "./data";

export interface Tune { band: Band; scale: Scale; bpm: number; root: number; seed: number; heat: 0 | 1 | 2 | 3 }
const SCALES: Record<Scale, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], mixo: [0, 2, 4, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11],
  penta: [0, 2, 4, 7, 9, 12, 14], phryg: [0, 1, 3, 5, 7, 8, 10], harm: [0, 2, 3, 5, 7, 8, 11],
};
type Lead = "horn" | "kalimba" | "marimba" | "koto" | "oud" | "pan" | "organ" | "harp" | "choir" | "harpsi" | "erhu" | "celesta" | "whistle" | "dulcimer";
type Bass = "ost" | "pizz" | "drone" | "sub" | "pulse";
type Pad = "choir" | "strings" | "organ" | "glass" | "none";
type Kit = "taiko" | "tribal" | "frame" | "darbuka" | "anvil" | "log" | "waltz" | "ether" | "trailer" | "festival" | "dream" | "finale";
interface Def { lead: Lead; lead2: Lead; alt: Lead[]; bass: Bass; pad: Pad; kit: Kit; strings?: boolean; arp?: Lead; busy: number; steps: 12 | 16; swing?: number }
const DEF: Record<Band, Def> = {
  epic: { lead: "horn", lead2: "choir", alt: ["horn", "harp", "whistle", "choir"], bass: "ost", pad: "strings", kit: "taiko", strings: true, arp: "harp", busy: 0.5, steps: 16 },
  tribal: { lead: "marimba", lead2: "pan", alt: ["marimba", "kalimba", "pan", "whistle"], bass: "pizz", pad: "none", kit: "tribal", busy: 0.58, steps: 16 },
  nordic: { lead: "whistle", lead2: "harp", alt: ["whistle", "harp", "celesta", "horn"], bass: "drone", pad: "choir", kit: "frame", arp: "harp", busy: 0.5, steps: 16 },
  desert: { lead: "oud", lead2: "pan", alt: ["oud", "pan", "dulcimer", "choir"], bass: "pizz", pad: "strings", kit: "darbuka", strings: true, busy: 0.6, steps: 16 },
  forge: { lead: "horn", lead2: "organ", alt: ["horn", "organ", "choir", "erhu"], bass: "ost", pad: "choir", kit: "anvil", strings: true, busy: 0.45, steps: 16 },
  island: { lead: "kalimba", lead2: "dulcimer", alt: ["kalimba", "marimba", "harp", "whistle"], bass: "pizz", pad: "glass", kit: "log", arp: "marimba", busy: 0.55, steps: 16 },
  spooky: { lead: "harpsi", lead2: "organ", alt: ["harpsi", "organ", "celesta", "choir"], bass: "pizz", pad: "organ", kit: "waltz", busy: 0.55, steps: 12 },
  ethereal: { lead: "celesta", lead2: "choir", alt: ["celesta", "harp", "kalimba", "choir"], bass: "drone", pad: "glass", kit: "ether", arp: "celesta", busy: 0.42, steps: 16 },
  action: { lead: "horn", lead2: "erhu", alt: ["horn", "erhu", "choir", "organ"], bass: "pulse", pad: "strings", kit: "trailer", strings: true, busy: 0.45, steps: 16 },
  festival: { lead: "koto", lead2: "pan", alt: ["koto", "pan", "dulcimer", "whistle"], bass: "pizz", pad: "none", kit: "festival", arp: "koto", busy: 0.58, steps: 16 },
  dream: { lead: "harp", lead2: "celesta", alt: ["harp", "celesta", "choir", "kalimba"], bass: "sub", pad: "glass", kit: "dream", arp: "harp", busy: 0.45, steps: 12 },
  finale: { lead: "horn", lead2: "choir", alt: ["horn", "choir", "organ", "erhu"], bass: "ost", pad: "strings", kit: "finale", strings: true, busy: 0.5, steps: 16 },
};
const PROGS: Record<string, number[][]> = {
  bright: [[0, 4, 5, 3], [0, 3, 4, 4], [5, 3, 0, 4], [0, 5, 3, 4], [3, 4, 0, 0], [0, 4, 3, 4]],
  dark: [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 6], [0, 5, 3, 4], [5, 6, 0, 0], [0, 3, 6, 5]],
};
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
function rng(seed: number) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return (s >>> 8) / 16777216; }; }

export class FangMusic {
  private ctx: AudioContext | null = null; private out: GainNode | null = null; private rev: GainNode | null = null;
  private busL: GainNode | null = null; private busR: GainNode | null = null;
  private timer = 0; private next = 0; private step = 0; private sps = 0.12;
  private tune: Tune | null = null; private key = ""; private def: Def = DEF.epic; private sc: number[] = SCALES.major; private root = 60;
  private lead: Lead = "horn"; private lead2: Lead = "choir";
  private prog: number[] = []; private prog2: number[] = []; private theme: (number | null)[] = []; private theme2: (number | null)[] = [];
  private noise: AudioBuffer | null = null; private lite = false; private flip = false; private fill = 0;
  playing = false;

  menu() { this.play({ band: "epic", scale: "dorian", bpm: 92, root: 50, seed: 4242, heat: 0 }); }
  play(t: Tune) {
    const key = `${t.band}-${t.seed}-${t.heat}`;
    if (key === this.key && this.playing) return;
    this.stop(0.9);
    this.key = key; this.tune = t; this.def = DEF[t.band]; this.sc = SCALES[t.scale];
    const R = rng(t.seed * 13 + 7);
    this.root = t.root + [0, 2, -2, 3, -3, 5, -1, 1][Math.floor(R() * 8)];
    const A = this.def.alt; this.lead = A[Math.floor(R() * A.length)]; this.lead2 = R() < 0.5 ? this.def.lead2 : A[Math.floor(R() * A.length)];
    if (this.lead2 === this.lead) this.lead2 = this.lead === this.def.lead ? this.def.lead2 : this.def.lead;
    const bright = t.scale === "major" || t.scale === "mixo" || t.scale === "lydian" || t.scale === "penta";
    const P = PROGS[bright ? "bright" : "dark"];
    this.prog = P[Math.floor(R() * P.length)]; this.prog2 = P[Math.floor(R() * P.length)];
    const bpm = t.bpm * (0.95 + R() * 0.1) * (t.heat === 3 ? 1.1 : t.heat === 2 ? 1.05 : t.heat === 0 ? 0.85 : 1);
    this.sps = 60 / bpm / (this.def.steps === 12 ? 3 : 4);
    const N = this.def.steps, half = N / 2;
    const mk = (busy: number) => {
      const motif: (number | null)[] = []; let deg = [0, 2, 4][Math.floor(R() * 3)];
      for (let i = 0; i < half; i++) { motif.push(R() < (i % 2 === 0 ? 0.85 : busy) ? deg : null); deg += [-2, -1, 1, 1, 2, -1, 0, 3][Math.floor(R() * 8)]; deg = Math.max(-2, Math.min(9, deg)); }
      const m: (number | null)[] = [];
      for (let p = 0; p < 4; p++) for (let i = 0; i < half; i++) { let d = motif[i]; if (p === 1 && i >= half - 2) d = d !== null ? d + 1 : 2; if (p === 2) d = d !== null ? d + 2 : R() < busy ? 4 : null; if (p === 3 && i === half - 1) d = 0; m.push(d); }
      if (m[0] === null) m[0] = 0; return m;
    };
    this.theme = mk(this.def.busy); this.theme2 = mk(this.def.busy * 0.85); this.theme2[0] = 7;
    this.start();
  }
  /** a drum fill on the next bar (a leg starts, the boss shows up) */
  hitFill() { this.fill = this.def.steps; }
  private start() {
    const c = audio.ensure(); if (!c) return; this.ctx = c;
    const dest = audio.musicOut; if (!dest) return;
    this.lite = isPhone();
    this.out = c.createGain(); this.out.gain.value = 0.0001; this.out.connect(dest);
    this.out.gain.setTargetAtTime(this.tune?.heat === 0 ? 0.5 : 0.62, c.currentTime + 0.05, 0.5);
    const side = (pan: number) => { const g = c.createGain(); if (!this.lite && typeof c.createStereoPanner === "function") { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.out!); } else g.connect(this.out!); return g; };
    this.busL = side(-0.5); this.busR = side(0.5);
    const ro = audio.reverbOut; this.rev = c.createGain(); this.rev.gain.value = this.lite ? 0 : this.def.pad === "glass" || this.def.pad === "choir" ? 0.45 : 0.32; this.out.connect(this.rev); if (ro) this.rev.connect(ro);
    if (!this.noise) { const nb = c.createBuffer(1, c.sampleRate, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = nb; }
    this.next = c.currentTime + 0.15; this.step = 0; this.playing = true;
    this.timer = window.setInterval(() => this.schedule(), this.lite ? 50 : 25);
  }
  stop(fade = 0.5) {
    this.playing = false; clearInterval(this.timer);
    const o = this.out, c = this.ctx;
    if (o && c) { o.gain.setTargetAtTime(0.0001, c.currentTime, fade / 3); window.setTimeout(() => { try { o.disconnect(); } catch { /* gone */ } }, fade * 1000 + 300); }
    this.out = null; this.busL = null; this.busR = null; this.key = "";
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
  private note(deg: number, oct = 0) { const sc = this.sc, L = sc.length, o = Math.floor(deg / L); return this.root + sc[((deg % L) + L) % L] + 12 * (o + oct); }
  private tick(i: number, t: number) {
    const T = this.tune!, D = this.def, heat = T.heat, N = D.steps, beatLen = N === 12 ? 3 : 4;
    const bar = Math.floor(i / N), s = i % N, beat = Math.floor(s / beatLen), sub = s % beatLen;
    const section = Math.floor(bar / 8) % 4, chorus = section >= 2;
    const ch = (chorus ? this.prog2 : this.prog)[bar % 4];
    const root = this.note(ch, -1), third = this.note(ch + 2, -1), fifth = this.note(ch + 4, -1);
    const sp = this.sps, soft = heat === 0;
    if (s === 0 && D.pad !== "none") this.pad([root + 12, third + 12, fifth + 12], t, sp * N * 0.98, soft ? 0.016 : 0.022, D.pad);
    this.bassLine(D.bass, s, sub, beat, root, fifth, t, heat, N);
    // the string ostinato that drives an adventure: root–fifth–octave–fifth in sixteenths
    if (D.strings && heat >= 1 && (heat >= 2 || bar % 2 === 0 || chorus)) {
      const seq = [root + 12, fifth + 12, root + 24, fifth + 12];
      this.voice("erhu", seq[s % 4], t, sp * 0.8, heat >= 2 ? 0.014 : 0.01, s % 2 ? this.busR : this.busL, true);
    }
    if (D.arp && heat > 0 && sub % 2 === 0) {
      const seq = [root + 24, third + 24, fifth + 24, third + 36];
      this.flip = !this.flip;
      this.voice(D.arp, seq[Math.floor(s / 2) % 4], t, sp * 1.6, heat === 1 ? 0.012 : 0.016, this.flip ? this.busL : this.busR);
    }
    const th = chorus ? this.theme2 : this.theme, k = ((bar % 2) * N + s) % (N * 2), d = th[k % th.length];
    const ld = chorus ? this.lead2 : this.lead;
    const plucky = ld === "kalimba" || ld === "marimba" || ld === "koto" || ld === "oud" || ld === "harp" || ld === "harpsi" || ld === "celesta" || ld === "dulcimer";
    const every = plucky ? 1 : 2;
    if (k % every === 0 && d !== null && (heat > 1 || (heat === 1 && bar % 4 !== 3) || (heat === 0 && bar % 2 === 0 && s % beatLen === 0))) {
      const len = th[(k + every) % th.length] === null ? sp * every * 1.9 : sp * every * 0.95;
      this.voice(ld, this.note(ch + d, chorus ? 1 : 0) + 12, t, len, soft ? 0.026 : chorus ? 0.044 : 0.04, chorus ? this.busR : this.busL);
    }
    // a brass answer on the last beat of every other bar when it's hot
    if (heat >= 2 && s === N - beatLen && bar % 2 === 1) this.voice(D.kit === "festival" ? "koto" : "horn", root + 12, t, sp * 2.4, 0.034, null);
    this.drums(D.kit, s, beat, sub, bar, t, heat, N);
    if (this.fill > 0) { this.fill--; if (sub % 2 === 0) this.tom(140 - (N - this.fill) * 4, t, 0.35 + (N - this.fill) * 0.02); if (this.fill === 0) this.cym(t + sp, 0.14); }
  }
  private bassLine(kind: Bass, s: number, sub: number, beat: number, root: number, fifth: number, t: number, heat: number, N: number) {
    const sp = this.sps;
    if (heat === 0) { if (s === 0) this.bassNote(root - 12, t, sp * N * 0.6, 0.05, "drone"); return; }
    switch (kind) {
      case "ost": if (sub % 2 === 0 || heat >= 3) this.bassNote([root - 12, root - 12, fifth - 12, root][Math.floor(s / 2) % 4], t, sp * 1.6, 0.06, "bow"); break;
      case "pizz": if (sub === 0 || (heat >= 2 && sub === 2)) this.bassNote(beat % 2 ? fifth - 12 : root - 12, t, sp * 2, 0.07, "pizz"); break;
      case "drone": if (s === 0) this.bassNote(root - 12, t, sp * N * 0.95, 0.055, "drone"); if (heat >= 2 && sub === 0) this.bassNote(root - 24, t, sp * 1.2, 0.05, "pizz"); break;
      case "sub": if (s === 0 || s === N / 2 + (N === 12 ? 0 : 2)) this.bassNote(root - 12, t, sp * 5, 0.07, "sub"); break;
      case "pulse": this.bassNote(sub === 3 ? fifth - 12 : root - 12, t, sp * 0.8, 0.05, "bow"); break;
    }
  }
  private drums(kit: Kit, s: number, beat: number, sub: number, bar: number, t: number, heat: number, N: number) {
    const hot = heat >= 2;
    if (heat === 0) { if (s === 0 && bar % 2 === 0) this.taiko(t, 0.3); if (s === N / 2) this.shake(t, 0.02); return; }
    switch (kit) {
      case "taiko": if (s === 0 || s === 6 || s === 10) this.taiko(t, s === 0 ? 0.7 : 0.45); if (s === 4 || s === 12) { this.snare(t, 0.3); this.clap(t, 0.12); } if (sub === 2) this.hat(t, 0.03); if (hot && (s === 14 || s === 15)) this.tom(90, t, 0.4); break;
      case "tribal": { const pat = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0]; if (pat[s]) this.tom(s % 4 === 0 ? 110 : 170, t, 0.42); if (s % 2 === 0) this.shake(t, 0.04); if (s === 4 || s === 12) this.logDrum(520, t, 0.25); if (hot && s === 8) this.taiko(t, 0.5); if (s === 0) this.kick(t, 0.45); break; }
      case "frame": if (s === 0 || s === 8) this.frame(t, 0.6); if (s === 4 || s === 12) { this.clap(t, 0.3); this.kick(t, 0.25); } if (sub === 2) this.frame(t, 0.18); if (hot && s === 14) this.frame(t, 0.35); break;
      case "darbuka": { const doum = s === 0 || s === 7 || (hot && s === 10), tek = s === 4 || s === 10 || s === 12 || s === 14; if (doum) this.thump(96, 60, t, 0.42, 0.25); if (tek) this.rim(t, 0.45); if (sub === 1 || sub === 3) this.rim(t, 0.12); if (s % 2 === 0) this.shake(t, 0.025); break; }
      case "anvil": if (s === 0 || s === 8) this.taiko(t, 0.8); if (s === 4 || s === 12) { this.anvil(t, 0.35); this.snare(t, 0.3); } if (s === 6 || (hot && s === 14)) this.taiko(t, 0.5); if (sub === 2) this.anvil(t, 0.08); break;
      case "log": if (s === 0 || s === 8) this.kick(t, 0.45); if (s === 3 || s === 6 || s === 11 || s === 14) this.logDrum(s % 2 ? 420 : 560, t, 0.3); if (s % 2 === 0) this.shake(t, 0.035); if (hot && s === 12) this.clap(t, 0.25); break;
      case "waltz": if (s === 0) { this.kick(t, 0.45); this.thump(70, 45, t, 0.3, 0.4); } if (s === 4 || s === 8) { this.rim(t, 0.3); this.hat(t, 0.03); } if (hot && s === 10) this.tom(110, t, 0.3); if (s === 0 && bar % 4 === 0) this.chime(1800, t, 0.05); break;
      case "ether": if (s === 0 || s === 10) this.kick(t, 0.3); if (s === 8) this.rim(t, 0.2); if (sub === 2) this.hat(t, 0.02); if (s % 8 === 4) this.chime(2600 + (bar % 4) * 300, t, 0.04); break;
      case "trailer": if (s === 0 || s === 3 || s === 8 || s === 11) this.taiko(t, s % 8 === 0 ? 0.8 : 0.45); if (s === 4 || s === 12) { this.snare(t, 0.5); this.clap(t, 0.2); } this.hat(t, sub % 2 === 0 ? 0.04 : 0.02); if (hot && s >= 12) this.tom(80 + (s - 12) * 20, t, 0.35); if (s === 0 && bar % 4 === 0) this.boomHit(t, 0.3); break;
      case "festival": if (s === 0 || s === 6 || s === 8) this.taiko(t, s === 0 ? 0.7 : 0.4); if (s === 4 || s === 12) this.clap(t, 0.32); if (sub === 2) this.chime(3200, t, 0.03); if (s === 14 && bar % 2) this.tom(160, t, 0.35); if (hot && s % 2 === 1) this.shake(t, 0.03); break;
      case "dream": if (s === 0) this.kick(t, 0.3); if (s === 6) this.rim(t, 0.18); if (sub === 0) this.shake(t, 0.02); if (s === 0 && bar % 2 === 0) this.chime(2200, t, 0.04); break;
      case "finale": if (s === 0 || s === 8) { this.taiko(t, 0.8); this.kick(t, 0.5); } if (s === 4 || s === 12) this.snare(t, 0.5); if (sub === 2) this.snare(t, 0.12); if (s === 0 && bar % 4 === 0) this.gong(t, 0.25); if (hot && s === 14) this.tom(70, t, 0.45); break;
    }
    if (bar % 8 === 7 && s >= N - 4) this.snare(t, 0.16);
    if (s === 0 && bar % 8 === 0 && heat > 0) this.cym(t, 0.08);
  }

  // ---------------------------------------------------------------- voices
  private env(g: GainNode, t: number, a: number, peak: number, dur: number, rel = 0.1) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + Math.max(a, dur)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel); }
  private osc(type: OscillatorType, f: number, t: number, end: number, to: AudioNode, det = 0) { const o = this.ctx!.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(to); o.start(t); o.stop(end); return o; }
  private pluckEnv(g: GainNode, t: number, vol: number, decay: number) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + decay); }
  private vib(o: OscillatorNode, f: number, t: number, end: number, rate = 5.5, depth = 0.006) { const c = this.ctx!, l = c.createOscillator(), g = c.createGain(); l.frequency.value = rate; g.gain.value = f * depth; l.connect(g); g.connect(o.frequency); l.start(t); l.stop(end); }
  private voice(kind: Lead, m: number, t: number, dur: number, vol: number, bus: GainNode | null, staccato = false) {
    const c = this.ctx!, g = c.createGain(), f = mtof(m), L = this.lite;
    g.connect(bus ?? this.out!);
    switch (kind) {
      case "horn": {
        const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 1.2; lp.connect(g);
        lp.frequency.setValueAtTime(500, t); lp.frequency.linearRampToValueAtTime(1500, t + 0.12);
        const o = this.osc("sawtooth", f, t, t + dur + 0.3, lp, 5); if (!L) this.osc("sawtooth", f, t, t + dur + 0.3, lp, -5); this.vib(o, f, t + 0.15, t + dur + 0.3, 5, 0.004);
        this.env(g, t, 0.07, vol * 0.85, dur, 0.18); break;
      }
      case "choir": {
        const f1 = c.createBiquadFilter(), f2 = c.createBiquadFilter(); f1.type = f2.type = "bandpass"; f1.frequency.value = 760; f2.frequency.value = 1150; f1.Q.value = f2.Q.value = 5; f1.connect(g); f2.connect(g);
        const o = this.osc("sawtooth", f, t, t + dur + 0.4, f1, 4); this.osc("sawtooth", f, t, t + dur + 0.4, f2, -4); if (!L) this.osc("sawtooth", f * 2, t, t + dur + 0.4, f1, 7); this.vib(o, f, t, t + dur + 0.4, 5, 0.005);
        this.env(g, t, 0.16, vol * 2.4, dur, 0.3); break;
      }
      case "erhu": {
        const bp = c.createBiquadFilter(); bp.type = staccato ? "lowpass" : "bandpass"; bp.frequency.value = staccato ? 2200 : 1500; bp.Q.value = staccato ? 0.8 : 2; bp.connect(g);
        const o = this.osc("sawtooth", staccato ? f : f * 0.95, t, t + dur + 0.2, bp, 3); if (!staccato) { o.frequency.linearRampToValueAtTime(f, t + 0.08); this.vib(o, f, t + 0.1, t + dur + 0.2, 6, 0.012); }
        if (staccato) this.pluckEnv(g, t, vol * 1.1, Math.max(0.08, dur)); else this.env(g, t, 0.09, vol * 1.2, dur, 0.14); break;
      }
      case "kalimba": case "marimba": case "celesta": {
        this.osc("sine", f, t, t + 1.4, g);
        if (!L) { const g2 = c.createGain(); g2.gain.value = kind === "marimba" ? 0.3 : 0.22; g2.connect(g); this.osc("sine", f * (kind === "kalimba" ? 5.4 : kind === "marimba" ? 4 : 4), t, t + 0.12, g2); if (kind === "celesta") { const g3 = c.createGain(); g3.gain.value = 0.12; g3.connect(g); this.osc("sine", f * 8, t, t + 0.4, g3); } }
        this.pluckEnv(g, t, vol * 1.6, kind === "marimba" ? 0.45 : kind === "kalimba" ? 0.7 : 1.2); break;
      }
      case "koto": case "oud": case "harpsi": case "dulcimer": {
        const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = kind === "koto" ? 3 : 2; lp.connect(g);
        lp.frequency.setValueAtTime(kind === "harpsi" ? 6000 : 4200, t); lp.frequency.exponentialRampToValueAtTime(kind === "harpsi" ? 2400 : 800, t + 0.35);
        const o = this.osc(kind === "harpsi" ? "square" : kind === "dulcimer" ? "triangle" : "sawtooth", kind === "oud" ? f * 0.97 : f, t, t + 1.2, lp);
        if (kind === "oud") o.frequency.linearRampToValueAtTime(f, t + 0.05);
        if (kind === "koto") { o.frequency.setValueAtTime(f, t + 0.25); o.frequency.linearRampToValueAtTime(f * 0.985, t + 0.8); }
        if (!L) this.osc(kind === "dulcimer" ? "triangle" : "sawtooth", f * (kind === "harpsi" ? 2 : 1.003), t, t + 0.6, lp, kind === "dulcimer" ? 9 : 0);
        this.pluckEnv(g, t, vol * (kind === "harpsi" ? 0.9 : 1.3), kind === "koto" ? 1.0 : kind === "dulcimer" ? 1.1 : kind === "oud" ? 0.6 : 0.5); break;
      }
      case "harp": { this.osc("triangle", f, t, t + 1.6, g); if (!L) { const g2 = c.createGain(); g2.gain.value = 0.3; g2.connect(g); this.osc("sine", f * 2, t, t + 0.8, g2); } this.pluckEnv(g, t, vol * 1.5, 1.4); break; }
      case "pan": case "whistle": {
        const o = this.osc("sine", f, t, t + dur + 0.2, g); this.vib(o, f, t + 0.1, t + dur + 0.2, kind === "whistle" ? 6 : 5, kind === "whistle" ? 0.008 : 0.006);
        if (this.noise && !L) { const nz = c.createBufferSource(); nz.buffer = this.noise; const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = f * 2; bp.Q.value = 2.5; const ng = c.createGain(); ng.gain.value = kind === "pan" ? 0.22 : 0.08; nz.connect(bp); bp.connect(ng); ng.connect(g); nz.start(t, Math.random() * 0.5); nz.stop(t + dur + 0.2); }
        this.env(g, t, kind === "pan" ? 0.06 : 0.03, vol * 1.3, dur, 0.12); break;
      }
      case "organ": {
        for (const [mul, gv] of L ? [[1, 1], [2, 0.5]] : [[1, 1], [2, 0.55], [3, 0.3], [4, 0.2]]) { const gg = c.createGain(); gg.gain.value = gv; gg.connect(g); this.osc("sine", f * mul, t, t + dur + 0.2, gg); }
        this.env(g, t, 0.03, vol * 0.9, dur, 0.1); break;
      }
    }
  }
  private pad(ms: number[], t: number, dur: number, vol: number, kind: Pad) {
    const c = this.ctx!;
    const voices = this.lite ? ms.slice(0, 2) : ms;
    voices.forEach((m, k) => {
      const g = c.createGain(), f = c.createBiquadFilter();
      f.type = kind === "choir" ? "bandpass" : "lowpass"; f.frequency.value = kind === "strings" ? 1500 : kind === "glass" ? 2600 : kind === "choir" ? 800 : 1200; f.Q.value = kind === "choir" ? 3 : 0.8;
      f.connect(g); g.connect((k % 2 ? this.busR : this.busL) ?? this.out!);
      this.osc(kind === "glass" ? "sine" : kind === "organ" ? "triangle" : "sawtooth", mtof(kind === "glass" ? m + 12 : m), t, t + dur + 0.5, f, kind === "strings" ? -6 : 4);
      if (!this.lite && (kind === "strings" || kind === "choir")) this.osc("sawtooth", mtof(m), t, t + dur + 0.5, f, 8);
      this.env(g, t, dur * 0.25, (kind === "glass" ? vol * 1.4 : kind === "choir" ? vol * 2.2 : vol) * 1.2, dur, 0.4);
    });
  }
  private bassNote(m: number, t: number, dur: number, vol: number, kind: "bow" | "pizz" | "drone" | "sub") {
    const c = this.ctx!, g = c.createGain(); g.connect(this.out!);
    if (kind === "sub") { this.osc("sine", mtof(m), t, t + dur + 0.2, g); this.osc("triangle", mtof(m), t, t + dur + 0.2, g); this.env(g, t, 0.02, vol, dur, 0.15); }
    else if (kind === "drone") { const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 380; lp.connect(g); this.osc("sawtooth", mtof(m), t, t + dur + 0.5, lp, 6); if (!this.lite) this.osc("sawtooth", mtof(m + 7), t, t + dur + 0.5, lp, -6); this.env(g, t, dur * 0.2, vol * 0.9, dur, 0.4); }
    else if (kind === "bow") { const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 700; lp.Q.value = 1.5; lp.connect(g); this.osc("sawtooth", mtof(m), t, t + dur + 0.1, lp); this.osc("sine", mtof(m) * 0.5, t, t + dur + 0.1, g); this.env(g, t, 0.012, vol, dur * 0.7, 0.06); }
    else { const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(1400, t); lp.frequency.exponentialRampToValueAtTime(240, t + 0.2); lp.connect(g); this.osc("triangle", mtof(m), t, t + dur + 0.2, lp); this.osc("sine", mtof(m), t, t + dur + 0.2, g); this.pluckEnv(g, t, vol * 1.4, dur + 0.15); }
  }
  private hit(t: number, vol: number, type: BiquadFilterType, f: number, dur: number, bus: GainNode | null = null) {
    const c = this.ctx!, s = c.createBufferSource(); s.buffer = this.noise;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = 0.8;
    const g = c.createGain(); s.connect(fl); fl.connect(g); g.connect(bus ?? this.out!);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  private thump(f0: number, f1: number, t: number, vol: number, dur: number, bus: GainNode | null = null) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.6); o.connect(g); g.connect(bus ?? this.out!);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.start(t); o.stop(t + dur + 0.05);
  }
  private kick(t: number, v: number) { this.thump(120, 44, t, v * 0.55, 0.3); }
  private taiko(t: number, v: number) { this.thump(92, 38, t, v * 0.7, 0.55); this.hit(t, v * 0.12, "lowpass", 900, 0.12); }
  private tom(f: number, t: number, v: number) { this.thump(f * 1.5, f, t, v * 0.45, 0.4, this.flip ? this.busL : this.busR); }
  private frame(t: number, v: number) { this.thump(130, 80, t, v * 0.45, 0.35); this.hit(t, v * 0.1, "bandpass", 1200, 0.1); }
  private snare(t: number, v: number) { this.hit(t, v * 0.25, "bandpass", 1800, 0.16); this.thump(230, 160, t, v * 0.1, 0.08); }
  private clap(t: number, v: number) { for (let k = 0; k < 3; k++) this.hit(t + k * 0.011, v * 0.18, "bandpass", 1500, 0.09); }
  private rim(t: number, v: number) { this.thump(1600, 1150, t, v * 0.22, 0.04); this.hit(t, v * 0.1, "bandpass", 3400, 0.03, this.busR); }
  private logDrum(f: number, t: number, v: number) { const c = this.ctx!, g = c.createGain(); g.connect(this.busL ?? this.out!); this.osc("sine", f, t, t + 0.3, g); this.pluckEnv(g, t, v * 0.6, 0.22); }
  private anvil(t: number, v: number) { const c = this.ctx!, g = c.createGain(); g.connect(this.busR ?? this.out!); this.osc("square", 1250, t, t + 0.6, g); this.osc("square", 1870, t, t + 0.6, g); this.osc("sine", 3100, t, t + 0.6, g); this.pluckEnv(g, t, v * 0.25, 0.5); }
  private hat(t: number, v: number) { this.hit(t, v, "highpass", 7500, 0.045, this.busR); }
  private shake(t: number, v: number) { this.hit(t, v, "bandpass", 6400, 0.06, this.busL); }
  private cym(t: number, v: number) { this.hit(t, v, "highpass", 5200, 1.5, this.busL); }
  private gong(t: number, v: number) { const c = this.ctx!, g = c.createGain(); g.connect(this.out!); for (const f of [62, 93, 148, 211]) this.osc("sine", f, t, t + 3.2, g, Math.random() * 20); this.pluckEnv(g, t, v * 0.5, 3); this.hit(t, v * 0.2, "bandpass", 2400, 2.2, this.busR); }
  private boomHit(t: number, v: number) { this.thump(70, 28, t, v * 1.2, 1.2); this.hit(t, v * 0.3, "lowpass", 600, 0.8); }
  private chime(f: number, t: number, v: number) { const c = this.ctx!, g = c.createGain(); g.connect(this.busR ?? this.out!); this.osc("sine", f, t, t + 1.2, g); this.osc("sine", f * 1.5, t, t + 0.8, g); this.pluckEnv(g, t, v, 1.1); }
}
