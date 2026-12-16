// Valet Vendetta's music: a band played live through the site's sound engine (no music files), with its own sound in
// every district: dusty lo-fi keys and boom-bap on Maple Lane, an 80s synthwave drive downtown, trap with 808s and hat
// rolls in the Lantern Quarter, a dark acid techno pulse at the docks, twangy surf guitar on the Sunset Strip, soft bells
// and a chill beat in Frostpeak, steel drums over a tropical bounce at the bay, chopped breakbeats in the railyard,
// rolling drum & bass up on the roof decks, electro arps at the jetport, a swinging big-band walk on the Lucky Strip and
// a war march with brass and taiko at the Works. Every stage and every job is seeded with its own melody (a motif that
// answers itself, AABA), chords, key, tempo and lead, so the music changes at each job and never repeats; chases and
// bosses play hotter, sneaking softer, and the home screen gets a calm take. The band is spread across the stereo field
// (leads left and right, arps bouncing between them, pads wide) for a surround feel on headphones.
import { audio } from "@/lib/audio";
import { isPhone } from "@/lib/perf";
import type { Band, Scale } from "./data";

export interface Tune { band: Band; scale: Scale; bpm: number; root: number; seed: number; heat: 0 | 1 | 2 | 3 }
const SCALES: Record<Scale, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], mixo: [0, 2, 4, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11],
  penta: [0, 3, 5, 7, 10, 12, 15], phryg: [0, 1, 3, 5, 7, 8, 10], harm: [0, 2, 3, 5, 7, 8, 11],
};
type Lead = "keys" | "synth" | "pluck" | "bell" | "guitar" | "steel" | "sax" | "brass" | "chip" | "flute" | "glass" | "vibe" | "acid";
type Bass = "sub" | "808" | "reese" | "acid" | "walk" | "pluck" | "octave" | "tuba";
type Kit = "boombap" | "retro" | "trap" | "four" | "surf" | "soft" | "dembow" | "breaks" | "dnb" | "electro" | "swing" | "march";
interface Def { lead: Lead; lead2: Lead; alt: Lead[]; bass: Bass; pad: "warm" | "strings" | "glass" | "saw" | "none"; kit: Kit; chords?: "keys" | "stab" | "guitar"; arp?: "up" | "down" | "bounce"; busy: number; swing?: number; crackle?: boolean }
const DEF: Record<Band, Def> = {
  lofi: { lead: "keys", lead2: "vibe", alt: ["keys", "vibe", "flute", "guitar"], bass: "sub", pad: "warm", kit: "boombap", chords: "keys", busy: 0.45, swing: 0.18, crackle: true },
  synthwave: { lead: "synth", lead2: "bell", alt: ["synth", "bell", "sax", "chip"], bass: "octave", pad: "saw", kit: "retro", arp: "up", busy: 0.5 },
  trap: { lead: "bell", lead2: "flute", alt: ["bell", "flute", "pluck", "glass"], bass: "808", pad: "strings", kit: "trap", busy: 0.42 },
  techno: { lead: "acid", lead2: "synth", alt: ["acid", "synth", "chip", "pluck"], bass: "acid", pad: "none", kit: "four", chords: "stab", busy: 0.5 },
  surf: { lead: "guitar", lead2: "sax", alt: ["guitar", "sax", "keys", "brass"], bass: "walk", pad: "none", kit: "surf", chords: "guitar", busy: 0.58 },
  chill: { lead: "glass", lead2: "bell", alt: ["glass", "bell", "keys", "flute"], bass: "sub", pad: "glass", kit: "soft", arp: "down", busy: 0.38 },
  tropical: { lead: "steel", lead2: "pluck", alt: ["steel", "pluck", "flute", "vibe"], bass: "pluck", pad: "warm", kit: "dembow", chords: "stab", busy: 0.55 },
  breaks: { lead: "keys", lead2: "brass", alt: ["keys", "brass", "synth", "sax"], bass: "pluck", pad: "strings", kit: "breaks", chords: "stab", busy: 0.5, swing: 0.08 },
  dnb: { lead: "synth", lead2: "glass", alt: ["synth", "glass", "bell", "pluck"], bass: "reese", pad: "strings", kit: "dnb", arp: "bounce", busy: 0.4 },
  electro: { lead: "chip", lead2: "synth", alt: ["chip", "synth", "acid", "bell"], bass: "808", pad: "saw", kit: "electro", arp: "up", busy: 0.5 },
  swing: { lead: "sax", lead2: "brass", alt: ["sax", "brass", "vibe", "keys"], bass: "walk", pad: "none", kit: "swing", chords: "keys", busy: 0.6, swing: 0.3 },
  war: { lead: "brass", lead2: "synth", alt: ["brass", "synth", "guitar", "acid"], bass: "tuba", pad: "strings", kit: "march", busy: 0.48 },
};
const PROGS: Record<string, number[][]> = {
  bright: [[0, 4, 5, 3], [0, 3, 4, 4], [5, 3, 0, 4], [0, 5, 3, 4], [1, 4, 0, 5], [3, 4, 2, 5]],
  dark: [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 6], [0, 5, 3, 4], [0, 1, 0, 6], [5, 6, 0, 0]],
};
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
function rng(seed: number) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return (s >>> 8) / 16777216; }; }

export class ValetMusic {
  private ctx: AudioContext | null = null; private out: GainNode | null = null; private rev: GainNode | null = null;
  private busL: GainNode | null = null; private busR: GainNode | null = null;
  private timer = 0; private next = 0; private step = 0; private sps = 0.12;
  private tune: Tune | null = null; private key = ""; private def: Def = DEF.lofi; private sc: number[] = SCALES.major; private root = 60;
  private lead: Lead = "keys"; private lead2: Lead = "vibe";
  private prog: number[] = []; private prog2: number[] = []; private theme: (number | null)[] = []; private theme2: (number | null)[] = [];
  private noise: AudioBuffer | null = null; private lite = false; private arpFlip = false; private fill = 0;
  playing = false;

  menu() { this.play({ band: "synthwave", scale: "dorian", bpm: 96, root: 57, seed: 7717, heat: 0 }); }
  play(t: Tune) {
    const key = `${t.band}-${t.seed}-${t.heat}`;
    if (key === this.key && this.playing) return;
    this.stop(0.9);
    this.key = key; this.tune = t; this.def = DEF[t.band];
    this.sc = SCALES[t.scale];
    const R = rng(t.seed * 13 + 7);
    this.root = t.root + [0, 2, -2, 3, -3, 5, -1, 1][Math.floor(R() * 8)];
    const A = this.def.alt; this.lead = A[Math.floor(R() * A.length)]; this.lead2 = R() < 0.5 ? this.def.lead2 : A[Math.floor(R() * A.length)];
    if (this.lead2 === this.lead) this.lead2 = this.lead === this.def.lead ? this.def.lead2 : this.def.lead;
    const bright = t.scale === "major" || t.scale === "mixo" || t.scale === "lydian";
    const P = PROGS[bright ? "bright" : "dark"];
    this.prog = P[Math.floor(R() * P.length)]; this.prog2 = P[Math.floor(R() * P.length)];
    const bpm = t.bpm * (0.95 + R() * 0.1) * (t.heat === 3 ? 1.1 : t.heat === 2 ? 1.05 : t.heat === 0 ? 0.88 : 1);
    this.sps = 60 / bpm / 4;
    const mk = (busy: number) => {
      const motif: (number | null)[] = []; let deg = [0, 2, 4][Math.floor(R() * 3)];
      for (let i = 0; i < 8; i++) { motif.push(R() < (i % 2 === 0 ? 0.84 : busy) ? deg : null); deg += [-2, -1, 1, 1, 2, -1, 0, 3][Math.floor(R() * 8)]; deg = Math.max(-2, Math.min(9, deg)); }
      const m: (number | null)[] = [];
      for (let p = 0; p < 4; p++) for (let i = 0; i < 8; i++) { let d = motif[i]; if (p === 1 && i >= 6) d = d !== null ? d + 1 : 2; if (p === 2) d = d !== null ? d + 2 : R() < busy ? 4 : null; if (p === 3 && i === 7) d = 0; m.push(d); }
      if (m[0] === null) m[0] = 0; return m;
    };
    this.theme = mk(this.def.busy); this.theme2 = mk(this.def.busy * 0.85); this.theme2[0] = 7;
    this.start();
  }
  /** a short drum fill on the next bar (a job starts, the boss shows up) */
  hitFill() { this.fill = 16; }
  private start() {
    const c = audio.ensure(); if (!c) return; this.ctx = c;
    const dest = audio.musicOut; if (!dest) return;
    this.lite = isPhone();
    this.out = c.createGain(); this.out.gain.value = 0.0001; this.out.connect(dest);
    this.out.gain.setTargetAtTime(this.tune?.heat === 0 ? 0.48 : 0.6, c.currentTime + 0.05, 0.5);
    const side = (pan: number) => { const g = c.createGain(); if (!this.lite && typeof c.createStereoPanner === "function") { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.out!); } else g.connect(this.out!); return g; };
    this.busL = side(-0.45); this.busR = side(0.45);
    const ro = audio.reverbOut; this.rev = c.createGain(); this.rev.gain.value = this.lite ? 0 : this.def.pad === "glass" || this.def.kit === "dnb" ? 0.4 : 0.28; this.out.connect(this.rev); if (ro) this.rev.connect(ro);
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
    const T = this.tune!, D = this.def, heat = T.heat, N = 16;
    const bar = Math.floor(i / N), s = i % N, beat = Math.floor(s / 4), sub = s % 4;
    const section = Math.floor(bar / 8) % 4, chorus = section >= 2;
    const ch = (chorus ? this.prog2 : this.prog)[bar % 4];
    const root = this.note(ch, -1), third = this.note(ch + 2, -1), fifth = this.note(ch + 4, -1), sev = this.note(ch + 6, -1);
    const sp = this.sps, soft = heat === 0 || heat === 1 && D.kit === "soft";
    if (s === 0 && D.pad !== "none") this.pad([root + 12, third + 12, fifth + 12], t, sp * N * 0.98, soft ? 0.016 : 0.022, D.pad);
    if (D.chords && heat > 0) {
      const on = D.chords === "keys" ? s === 0 || s === 7 || (s === 10 && bar % 2 === 1) : D.chords === "guitar" ? s % 4 === 2 : s === 3 || s === 6 || s === 11 || (heat >= 2 && s === 14);
      if (on) this.chord([root + 12, third + 12, fifth + 12, sev + 12], t, D.chords, soft ? 0.014 : 0.02);
    }
    this.bassLine(D.bass, s, sub, beat, root, fifth, t, heat);
    if (D.arp && heat > 0 && sub % 2 === 0) {
      const seq = D.arp === "down" ? [fifth + 36, third + 36, root + 36, fifth + 24] : D.arp === "bounce" ? [root + 24, fifth + 24, root + 36, fifth + 24] : [root + 24, third + 24, fifth + 24, third + 36];
      this.arpFlip = !this.arpFlip;
      this.voice(D.arp === "down" ? "bell" : "chip", seq[(s / 2) % 4], t, sp * 1.4, heat === 1 ? 0.01 : 0.014, this.arpFlip ? this.busL : this.busR);
    }
    const th = chorus ? this.theme2 : this.theme, k = ((bar % 2) * N + s) % (N * 2), d = th[k % th.length];
    const ld = chorus ? this.lead2 : this.lead;
    const every = ld === "pluck" || ld === "bell" || ld === "chip" || ld === "steel" || ld === "vibe" || ld === "guitar" || ld === "acid" ? 1 : 2;
    if (k % every === 0 && d !== null && (heat > 1 || (heat === 1 && (bar % 4 !== 3)) || (heat === 0 && bar % 2 === 0 && s % 4 === 0))) {
      const len = th[(k + every) % th.length] === null ? sp * every * 1.9 : sp * every * 0.95;
      this.voice(ld, this.note(ch + d, chorus ? 1 : 0) + 12, t, len, soft ? 0.026 : chorus ? 0.044 : 0.04, chorus ? this.busR : this.busL);
    }
    if (heat >= 2 && (s === N - 2 || s === N / 2 - 2) && bar % 2 === 1) this.voice(D.kit === "march" || D.kit === "swing" ? "brass" : "synth", root + 12, t, sp * 1.2, 0.04, null);
    if (D.crackle && !this.lite && sub === 0 && Math.random() < 0.5) this.hit(t + Math.random() * sp, 0.012, "highpass", 3000, 0.02, Math.random() < 0.5 ? this.busL : this.busR);
    this.drums(D.kit, s, beat, sub, bar, t, heat);
    if (this.fill > 0) { this.fill--; if (sub % 2 === 0) this.snare(t, 0.12 + (16 - this.fill) * 0.02); if (this.fill === 0) this.cym(t + sp, 0.12); }
  }
  private bassLine(kind: Bass, s: number, sub: number, beat: number, root: number, fifth: number, t: number, heat: number) {
    const sp = this.sps;
    if (heat === 0) { if (s === 0) this.bassNote(root - 12, t, sp * 8, 0.045, "sub"); return; }
    switch (kind) {
      case "sub": if (s === 0 || s === 10 || (heat >= 2 && s === 6)) this.bassNote(root - 12, t, sp * 5, 0.07, "sub"); break;
      case "808": if (s === 0 || s === 7 || s === 10 || (heat >= 2 && s === 14)) this.bassNote(s === 10 ? fifth - 12 : root - 12, t, sp * 4, 0.085, "808"); break;
      case "reese": if (s === 0 || s === 6 || s === 10) this.bassNote(s === 6 ? fifth - 12 : root - 12, t, sp * 3.5, 0.06, "reese"); break;
      case "acid": if (sub !== 3 || heat >= 2) this.bassNote([root - 12, root, root - 12, fifth - 12][sub] + (s === 14 ? 12 : 0), t, sp * 0.8, 0.05, "acid"); break;
      case "walk": if (sub === 0) { const w = [root - 12, root - 12 + 4, fifth - 12, root - 12 + 9][beat % 4]; this.bassNote(w, t, sp * 3.4, 0.065, "pluck"); } break;
      case "pluck": if (s === 0 || s === 3 || s === 8 || s === 11 || (heat >= 2 && s === 14)) this.bassNote(s === 11 ? fifth - 12 : root - 12, t, sp * 1.6, 0.065, "pluck"); break;
      case "octave": if (sub % 2 === 0) this.bassNote(s % 4 === 2 ? root : root - 12, t, sp * 1.6, 0.055, "pluck"); break;
      case "tuba": if (s % 4 === 0) this.bassNote(s % 8 === 0 ? root - 12 : fifth - 12, t, sp * 2.4, 0.07, "tuba"); break;
    }
  }
  private drums(kit: Kit, s: number, beat: number, sub: number, bar: number, t: number, heat: number) {
    const hot = heat >= 2;
    if (heat === 0) { if (s === 0 && bar % 2 === 0) this.kick(t, 0.25); if (sub === 2) this.hat(t, 0.02); return; }
    switch (kit) {
      case "boombap": if (s === 0 || s === 10 || (s === 7 && bar % 2)) this.kick(t, 0.55); if (s === 4 || s === 12) this.snare(t, 0.42); if (sub % 2 === 0) this.hat(t, sub === 0 ? 0.04 : 0.025); break;
      case "retro": if (s % 4 === 0) this.kick(t, 0.5); if (s === 4 || s === 12) { this.snare(t, 0.5); this.clap(t, 0.2); } if (sub === 2) this.hat(t, 0.05); if (hot && sub === 1) this.hat(t, 0.02); break;
      case "trap": if (s === 0 || s === 11 || (hot && s === 6)) this.kick(t, 0.5); if (s === 8) { this.clap(t, 0.4); this.snare(t, 0.2); } if (sub % 2 === 0 || (bar % 2 && s >= 12)) this.hat(t, s >= 12 && bar % 2 ? 0.025 : 0.035); if (bar % 4 === 3 && s >= 12) this.hat(t + this.sps / 2, 0.02); break;
      case "four": this.kick(t, s % 4 === 0 ? 0.6 : 0); if (sub === 2) this.ohat(t, 0.06); if (sub === 1 || sub === 3) this.hat(t, 0.02); if (s === 4 || s === 12) this.clap(t, 0.25); if (hot && s === 14) this.snare(t, 0.15); break;
      case "surf": if (s === 0 || s === 8 || s === 10) this.kick(t, 0.5); if (s === 4 || s === 12) this.snare(t, 0.48); this.hat(t, sub % 2 === 0 ? 0.05 : 0.02); if (bar % 4 === 3 && s >= 12) this.tom(110 - (s - 12) * 15, t, 0.4); break;
      case "soft": if (s === 0 || s === 10) this.kick(t, 0.35); if (s === 8) this.rim(t, 0.25); if (sub === 2) this.hat(t, 0.025); if (s % 8 === 4) this.chime(2400 + (bar % 4) * 300, t, 0.035); break;
      case "dembow": if (s === 0 || s === 8) this.kick(t, 0.55); if (s === 3 || s === 6 || s === 11 || s === 14) this.rim(t, 0.35); if (sub % 2 === 0) this.shake(t, 0.035); if (hot && s === 12) this.clap(t, 0.25); break;
      case "breaks": { const k = [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0][s], sn = [0, 0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0][s]; if (k) this.kick(t, 0.55); if (sn) this.snare(t, s === 7 || s === 9 ? 0.22 : 0.48); this.hat(t, sub % 2 === 0 ? 0.045 : 0.02); break; }
      case "dnb": if (s === 0 || s === 10) this.kick(t, 0.55); if (s === 4 || s === 12) this.snare(t, 0.5); if (s === 7 && bar % 2) this.snare(t, 0.18); this.hat(t, sub % 2 === 0 ? 0.04 : 0.025); if (hot && s === 15) this.kick(t, 0.35); break;
      case "electro": if (s === 0 || s === 6 || s === 10) this.kick(t, 0.55); if (s === 4 || s === 12) this.clap(t, 0.4); if (sub % 2 === 0) this.hat(t, 0.035); if (s === 14 && bar % 2) this.cowbell(t, 0.1); break;
      case "swing": if (s === 0 || s === 8) this.kick(t, 0.3); if (s === 4 || s === 12) this.snare(t, 0.2); if (sub === 0 || sub === 3) this.ride(t, sub === 0 ? 0.05 : 0.03); break;
      case "march": if (s === 0 || s === 8) this.kick(t, 0.6); if (s === 4 || s === 12) this.snare(t, 0.5); if (sub === 2) this.snare(t, 0.12); if (s === 0 || s === 6) this.tom(60, t, 0.5); if (s === 0 && bar % 4 === 0) this.cym(t, 0.12); break;
    }
    if (bar % 8 === 7 && s >= 12 && kit !== "swing") this.snare(t, 0.16);
    if (s === 0 && bar % 8 === 0 && heat > 0) this.cym(t, 0.07);
  }

  // ---------------------------------------------------------------- voices
  private env(g: GainNode, t: number, a: number, peak: number, dur: number, rel = 0.1) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + Math.max(a, dur)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel); }
  private osc(type: OscillatorType, f: number, t: number, end: number, to: AudioNode, det = 0) { const o = this.ctx!.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(to); o.start(t); o.stop(end); return o; }
  private pluckEnv(g: GainNode, t: number, vol: number, decay: number) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + decay); }
  private voice(kind: Lead, m: number, t: number, dur: number, vol: number, bus: GainNode | null) {
    const c = this.ctx!, g = c.createGain(), f = mtof(m);
    g.connect(bus ?? this.out!);
    switch (kind) {
      case "keys": case "vibe": {
        // an electric piano: a sine with a bell-like tine on top; the vibraphone wobbles
        this.osc("sine", f, t, t + 1.4, g);
        if (!this.lite) { const g2 = c.createGain(); g2.gain.value = kind === "keys" ? 0.25 : 0.4; g2.connect(g); this.osc("sine", f * (kind === "keys" ? 7 : 4), t, t + 0.18, g2); }
        if (kind === "vibe") { const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 5; lg.gain.value = 0.35; lfo.connect(lg); lg.connect(g.gain); lfo.start(t); lfo.stop(t + 1.4); }
        this.pluckEnv(g, t, vol * 1.5, kind === "keys" ? 1.1 : 1.3); break;
      }
      case "pluck": case "guitar": {
        const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = kind === "guitar" ? 4 : 3; lp.connect(g);
        lp.frequency.setValueAtTime(kind === "guitar" ? 5000 : 4400, t); lp.frequency.exponentialRampToValueAtTime(kind === "guitar" ? 1400 : 900, t + 0.3);
        this.osc(kind === "guitar" ? "sawtooth" : "triangle", f, t, t + 0.9, lp);
        if (!this.lite) this.osc("sawtooth", f * 2, t, t + 0.25, lp, 4);
        if (kind === "guitar") { const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 7; lg.gain.value = 0.4; lfo.connect(lg); lg.connect(g.gain); lfo.start(t); lfo.stop(t + 0.9); }
        this.pluckEnv(g, t, vol * (kind === "guitar" ? 1.1 : 1.4), kind === "guitar" ? 0.7 : 0.45); break;
      }
      case "bell": case "glass": case "steel": {
        this.osc("sine", f, t, t + 1.6, g);
        if (!this.lite) { const g2 = c.createGain(); g2.gain.value = kind === "steel" ? 0.3 : 0.45; g2.connect(g); this.osc("sine", f * (kind === "bell" ? 2.76 : kind === "glass" ? 3.01 : 2.02), t, t + 0.6, g2); }
        this.pluckEnv(g, t, vol * 1.4, kind === "steel" ? 0.7 : kind === "glass" ? 1.5 : 1.1); break;
      }
      case "synth": case "sax": case "brass": case "acid": {
        const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = kind === "acid" ? 10 : 1.4; lp.connect(g);
        if (kind === "acid") { lp.frequency.setValueAtTime(2600, t); lp.frequency.exponentialRampToValueAtTime(420, t + dur); }
        else lp.frequency.value = kind === "sax" ? 1900 : kind === "brass" ? 2100 : 3200;
        const w: OscillatorType = kind === "sax" ? "square" : "sawtooth";
        const o = this.osc(w, f, t, t + dur + 0.3, lp, 6);
        if (!this.lite && kind !== "acid") this.osc(w, f, t, t + dur + 0.3, lp, -6);
        if (kind !== "acid") { const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = kind === "sax" ? 5.5 : 5; lg.gain.value = f * 0.005; lfo.connect(lg); lg.connect(o.frequency); lfo.start(t + 0.12); lfo.stop(t + dur + 0.3); }
        this.env(g, t, kind === "sax" ? 0.05 : kind === "acid" ? 0.004 : 0.03, vol * (kind === "sax" ? 0.7 : 0.85), dur, 0.12); break;
      }
      case "flute": {
        const o = this.osc("sine", f, t, t + dur + 0.2, g);
        const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 5.5; lg.gain.value = f * 0.007; lfo.connect(lg); lg.connect(o.frequency); lfo.start(t + 0.08); lfo.stop(t + dur + 0.2);
        if (this.noise && !this.lite) { const nz = c.createBufferSource(); nz.buffer = this.noise; const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = f * 2; bp.Q.value = 3; const ng = c.createGain(); ng.gain.value = 0.12; nz.connect(bp); bp.connect(ng); ng.connect(g); nz.start(t, Math.random() * 0.5); nz.stop(t + dur + 0.2); }
        this.env(g, t, 0.04, vol * 1.3, dur, 0.12); break;
      }
      case "chip": { const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 3200; lp.connect(g); this.osc("square", f, t, t + dur + 0.1, lp); this.env(g, t, 0.003, vol * 0.8, dur * 0.8, 0.04); break; }
    }
  }
  private chord(ms: number[], t: number, kind: "keys" | "stab" | "guitar", vol: number) {
    const n = this.lite ? 2 : ms.length;
    for (let k = 0; k < n; k++) {
      if (kind === "stab") { const c = this.ctx!, g = c.createGain(), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(3000, t); lp.frequency.exponentialRampToValueAtTime(600, t + 0.15); lp.connect(g); g.connect(k % 2 ? this.busR! : this.busL!); this.osc("sawtooth", mtof(ms[k]), t, t + 0.3, lp, k * 3); this.pluckEnv(g, t, vol * 1.2, 0.2); }
      else this.voice(kind === "keys" ? "keys" : "guitar", ms[k], t + k * (kind === "guitar" ? 0.012 : 0), this.sps * 2, vol, k % 2 ? this.busR : this.busL);
    }
  }
  private pad(ms: number[], t: number, dur: number, vol: number, kind: Def["pad"]) {
    const c = this.ctx!;
    const voices = this.lite ? ms.slice(0, 2) : ms;
    voices.forEach((m, k) => {
      const g = c.createGain(), f = c.createBiquadFilter();
      f.type = "lowpass"; f.frequency.value = kind === "strings" ? 1600 : kind === "glass" ? 2400 : kind === "saw" ? 1800 : 1100; f.Q.value = 0.8;
      f.connect(g); g.connect((k % 2 ? this.busR : this.busL) ?? this.out!);
      this.osc(kind === "glass" ? "sine" : kind === "warm" ? "triangle" : "sawtooth", mtof(kind === "glass" ? m + 12 : m), t, t + dur + 0.5, f, kind === "saw" ? 10 : kind === "strings" ? -6 : 4);
      if (!this.lite && kind === "saw") this.osc("sawtooth", mtof(m), t, t + dur + 0.5, f, -10);
      this.env(g, t, dur * 0.25, (kind === "glass" ? vol * 1.4 : vol) * 1.2, dur, 0.4);
    });
  }
  private bassNote(m: number, t: number, dur: number, vol: number, kind: "pluck" | "sub" | "tuba" | "808" | "reese" | "acid") {
    const c = this.ctx!, g = c.createGain(); g.connect(this.out!);
    if (kind === "sub") { this.osc("sine", mtof(m), t, t + dur + 0.2, g); this.osc("triangle", mtof(m), t, t + dur + 0.2, g); this.env(g, t, 0.02, vol, dur, 0.15); }
    else if (kind === "808") { const o = this.osc("sine", mtof(m) * 1.9, t, t + dur + 0.3, g); o.frequency.exponentialRampToValueAtTime(mtof(m), t + 0.06); if (!this.lite) { const d = c.createWaveShaper(); const cur = new Float32Array(64); for (let i = 0; i < 64; i++) { const x = i / 32 - 1; cur[i] = Math.tanh(x * 2.5); } d.curve = cur; const g2 = c.createGain(); g2.gain.value = 0.3; this.osc("sine", mtof(m), t, t + dur + 0.3, d); d.connect(g2); g2.connect(g); } this.env(g, t, 0.004, vol * 1.2, dur * 0.7, 0.25); }
    else if (kind === "reese") { const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 520; lp.Q.value = 2; lp.connect(g); this.osc("sawtooth", mtof(m), t, t + dur + 0.2, lp, 14); if (!this.lite) this.osc("sawtooth", mtof(m), t, t + dur + 0.2, lp, -14); this.osc("sine", mtof(m), t, t + dur + 0.2, g); this.env(g, t, 0.02, vol, dur, 0.12); }
    else if (kind === "acid") { const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 12; lp.frequency.setValueAtTime(1800 + Math.random() * 1200, t); lp.frequency.exponentialRampToValueAtTime(260, t + dur); lp.connect(g); this.osc("sawtooth", mtof(m), t, t + dur + 0.1, lp); this.env(g, t, 0.003, vol, dur * 0.7, 0.05); }
    else if (kind === "tuba") { const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 600; lp.connect(g); this.osc("sawtooth", mtof(m), t, t + dur + 0.2, lp); this.osc("sine", mtof(m), t, t + dur + 0.2, g); this.env(g, t, 0.03, vol, dur * 0.8, 0.1); }
    else { const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(1300, t); lp.frequency.exponentialRampToValueAtTime(220, t + 0.25); lp.connect(g); this.osc("sawtooth", mtof(m), t, t + dur + 0.2, lp); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * 1.3, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.15); }
  }
  private hit(t: number, vol: number, type: BiquadFilterType, f: number, dur: number, bus: GainNode | null = null) {
    const c = this.ctx!, s = c.createBufferSource(); s.buffer = this.noise;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = 0.8;
    const g = c.createGain(); s.connect(fl); fl.connect(g); g.connect(bus ?? this.out!);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  private thump(f0: number, f1: number, t: number, vol: number, dur: number) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.6); o.connect(g); g.connect(this.out!);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.start(t); o.stop(t + dur + 0.05);
  }
  private kick(t: number, v: number) { if (v > 0) this.thump(130, 42, t, v * 0.6, 0.32); }
  private tom(f: number, t: number, v: number) { this.thump(f * 1.6, f, t, v * 0.48, 0.42); }
  private snare(t: number, v: number) { this.hit(t, v * 0.26, "bandpass", 1900, 0.16); this.thump(240, 170, t, v * 0.12, 0.08); }
  private clap(t: number, v: number) { for (let k = 0; k < 3; k++) this.hit(t + k * 0.011, v * 0.18, "bandpass", 1500, 0.09); }
  private rim(t: number, v: number) { this.thump(1700, 1200, t, v * 0.25, 0.04); this.hit(t, v * 0.1, "bandpass", 3200, 0.03); }
  private cowbell(t: number, v: number) { const c = this.ctx!, g = c.createGain(); g.connect(this.busR ?? this.out!); this.osc("square", 560, t, t + 0.3, g); this.osc("square", 845, t, t + 0.3, g); this.pluckEnv(g, t, v * 0.5, 0.25); }
  private hat(t: number, v: number) { this.hit(t, v, "highpass", 7500, 0.045, this.busR); }
  private ohat(t: number, v: number) { this.hit(t, v, "highpass", 7000, 0.2, this.busR); }
  private ride(t: number, v: number) { this.hit(t, v, "bandpass", 5200, 0.35, this.busL); }
  private cym(t: number, v: number) { this.hit(t, v, "highpass", 5200, 1.4, this.busL); }
  private shake(t: number, v: number) { this.hit(t, v, "bandpass", 6200, 0.06, this.busL); }
  private chime(f: number, t: number, v: number) { const c = this.ctx!, g = c.createGain(); g.connect(this.busR ?? this.out!); this.osc("sine", f, t, t + 1.2, g); this.pluckEnv(g, t, v, 1.1); }
}
