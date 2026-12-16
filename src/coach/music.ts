// Cliffhanger Coach's score: road-trip music played live through the site's sound engine (no music files). Every
// region has its own band — surf guitar on the Coral Coast, accordion and yodel-ish whistles in Pine Ridge, a banjo
// hoedown in Sunset Canyon, a folk fiddle in Maple Valley, lofi keys in Sakura Hills, marimba in Jungle Falls, a tin
// whistle and bodhran in the Glacier Fjord, city pop in Neon Metro, rock in Lava Peaks, bossa nova in the Lavender
// Fields, a dreamy celesta in the Cloud Isles and chiptune in Starport Dunes. Every stage and every leg seeds its own
// key, chords and tune; the song runs in sections (cruise, open road, cruise, breather) and mutates every lap. A
// cheerful two-note "honk" motif opens each open-road section. Raids and bosses play hotter; stops play gently.
import { audio } from "@/lib/audio";
import { isPhone } from "@/lib/perf";
import type { Band } from "./regions";

export interface Score { band: Band; bpm: number; root: number; seed: number; heat: 0 | 1 | 2 }
type Lead = "surf" | "accordion" | "banjo" | "fiddle" | "epiano" | "marimba" | "whistle" | "synthbrass" | "power" | "nylon" | "celesta" | "pulse";
type Bass = "upright" | "slap" | "tuba" | "round" | "sub" | "pick" | "chip";
interface Style {
  scale: number[]; lead: Lead; lead2: Lead; bass: Bass; bassPat: string; pad: "warm" | "air" | "organ" | "none";
  kick: string; snare: string; hat: string; perc?: string; percKind?: "shaker" | "clap" | "bodhran" | "woodblock" | "rim" | "tamb" | "noise";
  swing: number; chop?: boolean; arp?: boolean; progs: number[][]; rhythm: string[]; crackle?: boolean;
}
const MAJ = [0, 2, 4, 5, 7, 9, 11], MIX = [0, 2, 4, 5, 7, 9, 10], DOR = [0, 2, 3, 5, 7, 9, 10], MIN = [0, 2, 3, 5, 7, 8, 10], PENT = [0, 2, 4, 7, 9, 12, 14], LYD = [0, 2, 4, 6, 7, 9, 11];
const HAPPY = [[0, 4, 5, 3], [0, 3, 4, 4], [0, 5, 3, 4], [3, 4, 0, 0], [0, 3, 0, 4]], JAZZY = [[1, 4, 0, 5], [0, 5, 1, 4], [3, 2, 1, 0], [0, 1, 3, 4]], ROCKY = [[0, 6, 3, 4], [0, 3, 6, 4], [5, 3, 0, 4]];
const S: Record<Band, Style> = {
  surf: { scale: MIX, lead: "surf", lead2: "synthbrass", bass: "pick", bassPat: "x.x.x.x.x.x.x.x.", pad: "organ", kick: "x...x...x...x...", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", perc: "x.xxx.xxx.xxx.xx", percKind: "shaker", swing: 0, progs: HAPPY, rhythm: ["x.x.x...x.x.x...", "x..xx.x.x...x..."] },
  alpine: { scale: MAJ, lead: "accordion", lead2: "whistle", bass: "tuba", bassPat: "x...x...x...x...", pad: "none", kick: "x.......x.......", snare: "....x.......x...", hat: "..x...x...x...x.", perc: "..x...x...x...x.", percKind: "woodblock", swing: 0.05, chop: true, progs: HAPPY, rhythm: ["x.x.x.x.x...x...", "x...x.x.x.x....."] },
  banjo: { scale: MIX, lead: "banjo", lead2: "fiddle", bass: "upright", bassPat: "x...x...x...x...", pad: "none", kick: "x.......x.......", snare: "....x.......x...", hat: "x.xxx.xxx.xxx.xx", perc: "....x.......x...", percKind: "clap", swing: 0.1, arp: true, progs: HAPPY, rhythm: ["xxx.x.x.xxx.x...", "x.x.xxx.x.x.x..."] },
  folk: { scale: DOR, lead: "fiddle", lead2: "accordion", bass: "upright", bassPat: "x.......x...x...", pad: "warm", kick: "x.......x.......", snare: "....x.......x...", hat: "..x...x...x...x.", perc: "x..x..x.x..x..x.", percKind: "tamb", swing: 0.12, progs: HAPPY, rhythm: ["x.x.x.x.x..x.x..", "x...x.x.x.x.x..."] },
  lofi: { scale: MAJ, lead: "epiano", lead2: "celesta", bass: "round", bassPat: "x......x..x.....", pad: "warm", kick: "x......x..x.....", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", swing: 0.18, progs: JAZZY, rhythm: ["x...x..x..x.....", "..x.x...x..x...."], crackle: true },
  marimba: { scale: PENT, lead: "marimba", lead2: "whistle", bass: "round", bassPat: "x..x..x.x..x..x.", pad: "air", kick: "x...x...x...x...", snare: "....x.......x...", hat: "..x...x...x...x.", perc: "x.xx.xx.x.xx.x.x", percKind: "shaker", swing: 0.06, arp: true, progs: HAPPY, rhythm: ["x.x..x.x..x.x...", "x..x..x.x.x....."] },
  celtic: { scale: DOR, lead: "whistle", lead2: "fiddle", bass: "round", bassPat: "x.....x.x.....x.", pad: "air", kick: "x.......x.......", snare: "........x.......", hat: "..x...x...x...x.", perc: "x.xx.xx.x.xx.xx.", percKind: "bodhran", swing: 0.08, progs: [[0, 6, 3, 4], [0, 3, 6, 0], [0, 6, 0, 4]], rhythm: ["x.xx.xx.x.xx.x..", "x..x.xx.x..x.xx."] },
  citypop: { scale: MAJ, lead: "synthbrass", lead2: "epiano", bass: "slap", bassPat: "x..x.xx...x.x.x.", pad: "warm", kick: "x...x...x...x...", snare: "....x.......x...", hat: "x.xox.xox.xox.xo", perc: "....x.......x...", percKind: "clap", swing: 0, arp: true, progs: JAZZY, rhythm: ["x..x..x.x...x...", "x.x...x...x.x..."] },
  rock: { scale: MIN, lead: "power", lead2: "surf", bass: "pick", bassPat: "x.x.x.x.x.x.x.x.", pad: "none", kick: "x...x.x.x...x...", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", swing: 0, progs: ROCKY, rhythm: ["x...x...x.x.x...", "x.x.x...x...x.x."] },
  bossa: { scale: MAJ, lead: "nylon", lead2: "whistle", bass: "upright", bassPat: "x..x....x..x....", pad: "warm", kick: "x..x....x..x....", snare: "................", hat: "x.x.x.x.x.x.x.x.", perc: "x..x..x...x..x..", percKind: "rim", swing: 0.04, progs: JAZZY, rhythm: ["x..x..x...x.x...", ".x..x..x..x....."] },
  dream: { scale: LYD, lead: "celesta", lead2: "epiano", bass: "sub", bassPat: "x.......x.......", pad: "air", kick: "x.......x.......", snare: "........x.......", hat: "..x...x...x...x.", swing: 0, arp: true, progs: [[0, 1, 4, 5], [0, 5, 1, 4], [3, 4, 0, 1]], rhythm: ["x...x...x.x.....", "x.x.....x...x..."] },
  chip: { scale: PENT, lead: "pulse", lead2: "pulse", bass: "chip", bassPat: "x.x.x.x.x.x.x.x.", pad: "none", kick: "x...x...x...x...", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", perc: "...x.......x....", percKind: "noise", swing: 0, arp: true, progs: HAPPY, rhythm: ["x.x.x.x.x...x...", "xx..x.x.x.x....."] },
};
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
function rng(seed: number) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return (s >>> 8) / 16777216; }; }

export class CoachMusic {
  private ctx: AudioContext | null = null; private out: GainNode | null = null; private rev: GainNode | null = null; private noise: AudioBuffer | null = null;
  private timer = 0; private next = 0; private step = 0; private sps = 0.12; private lite = false;
  private score: Score | null = null; private key = ""; private st: Style = S.surf;
  private progA: number[] = []; private progB: number[] = []; private melA: (number | null)[] = []; private melB: (number | null)[] = []; private lap = -1;
  playing = false;

  menu(band: Band = "surf") { this.play({ band, bpm: 108, root: 55, seed: 777, heat: 0 }); }
  play(s: Score) {
    const key = `${s.band}-${s.seed}-${s.heat}`;
    if (key === this.key && this.playing) return;
    this.stop(0.6);
    this.key = key; this.score = s; this.st = S[s.band] ?? S.surf;
    this.sps = 60 / (s.bpm * (s.heat === 2 ? 1.08 : s.heat === 0 ? 0.88 : 1)) / 4;
    this.lap = -1; this.compose(0);
    this.start();
  }
  private compose(lap: number) {
    if (lap === this.lap) return; this.lap = lap;
    const s = this.score!, R = rng(s.seed * 37 + lap * 1013 + 3), st = this.st;
    this.progA = st.progs[Math.floor(R() * st.progs.length)]; this.progB = st.progs[Math.floor(R() * st.progs.length)];
    const phrase = (lift: number) => {
      const rh = st.rhythm[Math.floor(R() * st.rhythm.length)], rh2 = st.rhythm[Math.floor(R() * st.rhythm.length)];
      const m: (number | null)[] = []; let deg = [0, 2, 4, 4, 7][Math.floor(R() * 5)] + lift;
      for (let bar = 0; bar < 2; bar++) for (let i = 0; i < 16; i++) {
        const r = (bar === 0 ? rh : rh2)[i];
        if (r === "x") { m.push(deg); deg += [1, -1, 2, 1, -2, 0, 3, -1][Math.floor(R() * 8)]; if (deg > 9 + lift) deg -= 4; if (deg < -1) deg += 3; } else m.push(null);
      }
      for (let i = 31; i >= 16; i--) if (m[i] !== null) { m[i] = lift; break; }
      return m;
    };
    this.melA = phrase(0); this.melB = phrase(2);
  }
  private start() {
    const c = audio.ensure(); if (!c) return; this.ctx = c;
    const dest = audio.musicOut; if (!dest) return;
    this.lite = isPhone();
    this.out = c.createGain(); this.out.gain.value = 0.0001; this.out.connect(dest);
    this.out.gain.setTargetAtTime(this.score?.heat === 0 ? 0.46 : 0.6, c.currentTime + 0.05, 0.45);
    const ro = audio.reverbOut; this.rev = c.createGain(); this.rev.gain.value = this.lite ? 0 : 0.3; this.out.connect(this.rev); if (ro) this.rev.connect(ro);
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
  pause() { const s = this.score; this.stop(0.2); this.score = s; }
  resume() { if (this.score && !this.playing) { const s = this.score; this.key = ""; this.play(s); } }
  dispose() { this.stop(0.2); this.score = null; }
  private schedule() {
    const c = this.ctx; if (!c || !this.playing || !this.score) return;
    const ahead = this.lite ? 0.9 : 0.5;
    while (this.next < c.currentTime + ahead) {
      const sw = this.step % 2 === 1 ? this.sps * this.st.swing * 2 : 0;
      this.tick(this.step, this.next + sw); this.step++; this.next += this.sps;
    }
  }
  private note(deg: number, oct = 0) { const sc = this.st.scale, L = sc.length, o = Math.floor(deg / L); return this.score!.root + sc[((deg % L) + L) % L] + 12 * (o + oct); }
  private tick(i: number, t: number) {
    const sc = this.score!, st = this.st, heat = sc.heat, sp = this.sps;
    const bar = Math.floor(i / 16), s = i % 16, lapBar = bar % 32, section = Math.floor(lapBar / 8);
    this.compose(Math.floor(bar / 32));
    const drive = section === 1 || (heat === 2 && section !== 3), brk = section === 3 && heat !== 2;
    const ch = (drive ? this.progB : this.progA)[bar % 4];
    const root = this.note(ch, -1), third = this.note(ch + 2, -1), fifth = this.note(ch + 4, -1);
    const hit = (p: string | undefined) => !!p && p[s] !== ".";
    const soft = (p: string) => p[s] === "o";
    if (s === 0 && st.pad !== "none" && (heat > 0 || bar % 2 === 0)) this.pad([root + 12, third + 12, fifth + 12], t, sp * 16 * (heat === 0 ? 2 : 1) * 0.98, brk ? 0.03 : 0.02, st.pad);
    if (st.crackle && s % 4 === 0 && !this.lite) this.crackle(t, sp * 4);
    if (lapBar === 8 && s === 0 && heat > 0) this.honk(root + 24, t);
    if (lapBar % 8 === 7 && s === 8 && heat > 0) this.riser(t, sp * 8);
    // drums
    if (heat === 0) { if (s === 0 && bar % 2 === 0) this.kick(t, 0.45); if (s === 8) this.hat(t, 0.22, false); }
    else {
      if (hit(st.kick) && !(brk && s !== 0)) this.kick(t, soft(st.kick) ? 0.5 : 0.82);
      if (hit(st.snare) && !brk) this.snare(t, soft(st.snare) ? 0.35 : 0.66, st.lead === "pulse");
      if ((hit(st.hat) || (heat === 2 && s % 2 === 1)) && !(brk && s % 4 !== 2)) this.hat(t, soft(st.hat) ? 0.22 : 0.4, s === 14 && drive);
      if (st.perc && hit(st.perc) && !this.lite) this.perc(st.percKind!, t);
      if (drive && s === 15 && bar % 4 === 3) { this.snare(t, 0.45, false); this.snare(t + sp * 0.5, 0.55, false); }
    }
    // bass
    if (hit(st.bassPat) && !(brk && s % 8 !== 0) && heat > 0) this.bass(st.bass, s % 8 === 4 && st.bass !== "sub" ? fifth - 12 : root - 12, t, sp * (st.bass === "sub" ? 7 : st.bass === "tuba" ? 2.4 : 1.6), drive ? 0.085 : 0.07, s);
    else if (heat === 0 && s === 0) this.bass("round", root - 12, t, sp * 12, 0.05, 0);
    // oom-pah chops (accordion off-beats) and arpeggios
    if (st.chop && heat > 0 && (s === 4 || s === 12) && !brk) for (const n of [third + 12, fifth + 12]) this.voice("accordion", n, t, sp * 1.4, 0.014);
    if (st.arp && heat > 0 && !brk && (drive || s % 2 === 0)) { const seq = [root + 24, third + 24, fifth + 24, third + 24 + 12]; this.voice(st.lead === "banjo" ? "banjo" : st.lead === "pulse" ? "pulse" : "celesta", seq[(drive ? s : s / 2) % 4], t, sp * 0.8, st.lead === "banjo" ? 0.018 : 0.011); }
    if (st.lead === "power" && drive && (s === 0 || s === 6 || s === 10) && bar % 2 === 0) for (const n of [root + 12, fifth + 12]) this.voice("power", n, t, sp * (s === 0 ? 3 : 1.6), 0.02);
    // the tune
    const mel = drive ? this.melB : this.melA, k = (bar % 2) * 16 + s, d = mel[k];
    if (d !== null && (heat > 0 || s % 4 === 0) && !(brk && bar % 2 === 1)) {
      let len = 1; while (len < 4 && mel[(k + len) % 32] === null) len++;
      this.voice(drive ? st.lead2 : st.lead, this.note(ch + d, drive ? 1 : 0) + 12, t, sp * len * 0.95, heat === 0 ? 0.026 : drive ? 0.044 : 0.038);
    }
    if (heat === 2 && s === 12 && bar % 2 === 1) this.voice("synthbrass", root + 12, t, sp * 3, 0.045);
  }
  // ---------------------------------------------------------------- instruments
  private env(t: number, a: number, d: number, peak: number, to: AudioNode) {
    const g = this.ctx!.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); g.connect(to); return g;
  }
  private osc(type: OscillatorType, f: number, t: number, end: number, to: AudioNode, det = 0) { const o = this.ctx!.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(to); o.start(t); o.stop(end); return o; }
  private noiseAt(t: number, dur: number, to: AudioNode) { const n = this.ctx!.createBufferSource(); n.buffer = this.noise; n.connect(to); n.start(t, Math.random() * 0.6); n.stop(t + dur); return n; }
  private filt(type: BiquadFilterType, f: number, q: number, to: AudioNode) { const b = this.ctx!.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; }
  private kick(t: number, v: number) {
    const c = this.ctx!, o = c.createOscillator(), g = this.env(t, 0.004, 0.28, 0.85 * v, this.out!);
    o.type = "sine"; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12); o.connect(g); o.start(t); o.stop(t + 0.36);
  }
  private snare(t: number, v: number, chip: boolean) {
    const g = this.env(t, 0.002, chip ? 0.08 : 0.16, 0.45 * v, this.out!); this.noiseAt(t, 0.2, this.filt(chip ? "highpass" : "bandpass", chip ? 3000 : 1900, 0.8, g));
    if (!chip) { const g2 = this.env(t, 0.002, 0.08, 0.26 * v, this.out!); this.osc("triangle", 210, t, t + 0.1, g2); }
  }
  private hat(t: number, v: number, open: boolean) { const g = this.env(t, 0.001, open ? 0.2 : 0.04, 0.2 * v, this.out!); this.noiseAt(t, open ? 0.22 : 0.05, this.filt("highpass", 8000, 0.7, g)); }
  private perc(kind: NonNullable<Style["percKind"]>, t: number) {
    switch (kind) {
      case "shaker": { const g = this.env(t, 0.012, 0.05, 0.06, this.out!); this.noiseAt(t, 0.07, this.filt("highpass", 5600, 0.6, g)); break; }
      case "clap": { for (let k = 0; k < 3; k++) { const g = this.env(t + k * 0.011, 0.001, 0.05 + k * 0.03, 0.14, this.out!); this.noiseAt(t + k * 0.011, 0.12, this.filt("bandpass", 1500, 1.2, g)); } break; }
      case "bodhran": { const c = this.ctx!, o = c.createOscillator(), g = this.env(t, 0.003, 0.22, 0.32, this.out!); o.type = "sine"; o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.15); o.connect(g); o.start(t); o.stop(t + 0.3); const g2 = this.env(t, 0.001, 0.04, 0.08, this.out!); this.noiseAt(t, 0.05, this.filt("lowpass", 1400, 0.7, g2)); break; }
      case "woodblock": { const g = this.env(t, 0.001, 0.06, 0.13, this.out!); this.osc("sine", 1250, t, t + 0.08, this.filt("bandpass", 1250, 6, g)); break; }
      case "rim": { const g = this.env(t, 0.001, 0.035, 0.12, this.out!); this.noiseAt(t, 0.05, this.filt("bandpass", 3600, 3, g)); break; }
      case "tamb": { const g = this.env(t, 0.002, 0.09, 0.08, this.out!); this.noiseAt(t, 0.11, this.filt("bandpass", 7200, 2, g)); break; }
      case "noise": { const g = this.env(t, 0.001, 0.07, 0.1, this.out!); this.noiseAt(t, 0.08, this.filt("bandpass", 900, 0.8, g)); break; }
    }
  }
  private bass(kind: Bass, m: number, t: number, dur: number, v: number, s: number) {
    const f = mtof(m), end = t + dur + 0.1;
    switch (kind) {
      case "upright": { const g = this.env(t, 0.006, dur * 0.8, v * 1.2, this.out!), lp = this.filt("lowpass", 700, 1, g); this.osc("triangle", s % 8 === 4 ? f * 1.5 : f, t, end, lp); this.osc("sine", f / 2, t, end, g); break; }
      case "slap": { const g = this.env(t, 0.002, dur * 0.6, v * 1.1, this.out!), lp = this.filt("lowpass", 2400, 3, g); lp.frequency.exponentialRampToValueAtTime(500, t + 0.12); this.osc("sawtooth", f, t, end, lp); this.osc("sine", f / 2, t, end, g); break; }
      case "tuba": { const g = this.env(t, 0.03, dur * 0.7, v * 1.2, this.out!), lp = this.filt("lowpass", 520, 1.5, g); this.osc("sawtooth", f, t, end, lp); this.osc("sine", f / 2, t, end, g); break; }
      case "round": { const g = this.env(t, 0.01, dur, v * 1.25, this.out!); this.osc("sine", f, t, end, g); this.osc("triangle", f * 2, t, t + 0.12, this.env(t, 0.004, 0.08, v * 0.3, this.out!)); break; }
      case "sub": { const g = this.env(t, 0.02, dur, v * 1.3, this.out!); this.osc("sine", f, t, end, g); break; }
      case "pick": { const g = this.env(t, 0.003, dur * 0.7, v * 0.9, this.out!), lp = this.filt("lowpass", 1100, 2, g); lp.frequency.exponentialRampToValueAtTime(380, t + dur); this.osc("sawtooth", f, t, end, lp); break; }
      case "chip": { const g = this.env(t, 0.002, dur * 0.8, v * 0.9, this.out!); this.osc("triangle", f, t, end, g); break; }
    }
  }
  private voice(kind: Lead, m: number, t: number, dur: number, v: number) {
    const c = this.ctx!, f = mtof(m), end = t + dur + 0.35;
    const vib = (o: OscillatorNode, rate: number, depth: number, at: number) => { if (this.lite) return; const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = rate; lg.gain.value = f * depth; l.connect(lg); lg.connect(o.frequency); l.start(at); l.stop(end); };
    switch (kind) {
      case "surf": {
        // a twangy, reverby surf guitar with tremolo picking on long notes
        const g = this.env(t, 0.003, Math.min(1, dur * 1.3), v * 1.1, this.out!), lp = this.filt("lowpass", 3800, 2, g); lp.frequency.exponentialRampToValueAtTime(1100, t + 0.4);
        const o = this.osc("sawtooth", f, t, end, lp); vib(o, 6.5, 0.008, t + 0.1);
        if (dur > this.sps * 2 && !this.lite) for (let k = 1; k < Math.floor(dur / 0.07); k++) { const g2 = this.env(t + k * 0.07, 0.002, 0.05, v * 0.4, this.out!); this.osc("sawtooth", f, t + k * 0.07, t + k * 0.07 + 0.06, this.filt("lowpass", 2600, 1, g2)); }
        break;
      }
      case "accordion": { const g = this.env(t, 0.03, dur, v * 0.8, this.out!), bp = this.filt("lowpass", 2600, 1, g); this.osc("sawtooth", f, t, end, bp, -9); if (!this.lite) this.osc("square", f, t, end, bp, 9); break; }
      case "banjo": { const g = this.env(t, 0.001, Math.min(0.35, dur), v * 1.2, this.out!), hp = this.filt("highpass", 300, 0.7, g); this.osc("square", f, t, end, this.filt("lowpass", 4800, 2, hp)); this.osc("triangle", f * 2, t, t + 0.1, this.env(t, 0.001, 0.06, v * 0.5, this.out!)); break; }
      case "fiddle": { const g = this.env(t, 0.06, dur, v * 0.75, this.out!), lp = this.filt("lowpass", 3000, 1.2, g); const o = this.osc("sawtooth", f, t, end, lp); vib(o, 5.8, 0.007, t + 0.12); break; }
      case "epiano": { const g = this.env(t, 0.004, Math.min(1.2, dur * 1.6), v, this.out!); this.osc("sine", f, t, end, g); this.osc("sine", f * 4, t, t + 0.2, this.env(t, 0.002, 0.12, v * 0.22, this.out!)); if (!this.lite) { const tr = c.createOscillator(), tg = c.createGain(); tr.frequency.value = 4.5; tg.gain.value = v * 0.3; tr.connect(tg); tg.connect(g.gain); tr.start(t); tr.stop(end); } break; }
      case "marimba": { const g = this.env(t, 0.002, Math.min(0.45, dur), v * 1.15, this.out!); this.osc("sine", f, t, end, g); this.osc("sine", f * 3.9, t, t + 0.08, this.env(t, 0.001, 0.05, v * 0.3, this.out!)); break; }
      case "whistle": { const g = this.env(t, 0.03, dur, v * 1.05, this.out!), o = this.osc("sine", f * 2, t, end, g); o.frequency.setValueAtTime(f * 1.94, t); o.frequency.exponentialRampToValueAtTime(f * 2, t + 0.05); vib(o, 5.5, 0.01, t + 0.15); if (!this.lite) { const ng = this.env(t, 0.02, dur * 0.5, v * 0.18, this.out!); this.noiseAt(t, dur, this.filt("bandpass", f * 4, 5, ng)); } break; }
      case "synthbrass": { const g = this.env(t, 0.035, dur, v, this.out!), lp = this.filt("lowpass", 900, 2, g); lp.frequency.setValueAtTime(700, t); lp.frequency.linearRampToValueAtTime(2800, t + 0.08); lp.frequency.exponentialRampToValueAtTime(1200, t + dur); this.osc("sawtooth", f, t, end, lp, -7); if (!this.lite) this.osc("sawtooth", f, t, end, lp, 7); break; }
      case "power": { const g = this.env(t, 0.004, dur, v * 0.9, this.out!), ws = this.filt("lowpass", 2200, 3, g); this.osc("sawtooth", f, t, end, ws, -12); this.osc("square", f * 1.5, t, end, ws, 10); break; }
      case "nylon": { const g = this.env(t, 0.003, Math.min(0.8, dur * 1.3), v * 1.1, this.out!), lp = this.filt("lowpass", 2200, 1, g); lp.frequency.exponentialRampToValueAtTime(700, t + 0.5); this.osc("triangle", f, t, end, lp); this.osc("sine", f * 2, t, t + 0.25, this.env(t, 0.002, 0.15, v * 0.3, this.out!)); break; }
      case "celesta": { const g = this.env(t, 0.002, dur + 0.6, v * 0.85, this.out!); this.osc("sine", f * 2, t, end + 0.5, g); this.osc("sine", f * 8.1, t, t + 0.3, this.env(t, 0.001, 0.2, v * 0.15, this.out!)); break; }
      case "pulse": { const g = this.env(t, 0.002, dur * 0.85, v * 0.7, this.out!); this.osc("square", f, t, end, g); break; }
    }
  }
  private pad(notes: number[], t: number, dur: number, v: number, kind: "warm" | "air" | "organ") {
    const g = this.ctx!.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + Math.min(0.8, dur * 0.3)); g.gain.setValueAtTime(v, t + dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + dur); g.connect(this.out!);
    const lp = this.filt("lowpass", kind === "air" ? 2400 : kind === "organ" ? 1800 : 1100, 0.7, g);
    for (const n of notes) { this.osc(kind === "organ" ? "sine" : kind === "air" ? "triangle" : "sawtooth", mtof(n), t, t + dur + 0.05, lp, -6); if (!this.lite && kind !== "organ") this.osc(kind === "air" ? "sine" : "sawtooth", mtof(n + (kind === "air" ? 12 : 0)), t, t + dur + 0.05, lp, 6); }
  }
  /** the signature: a cheerful two-note bus honk into the open road */
  private honk(m: number, t: number) {
    for (let k = 0; k < 2; k++) {
      const g = this.env(t + k * 0.22, 0.01, 0.16, 0.05, this.out!), lp = this.filt("lowpass", 1600, 2, g);
      this.osc("square", mtof(m - 12 + (k ? 4 : 0)), t + k * 0.22, t + k * 0.22 + 0.2, lp); this.osc("sawtooth", mtof(m - 12 + (k ? 4 : 0) + 7), t + k * 0.22, t + k * 0.22 + 0.2, lp);
    }
  }
  private riser(t: number, dur: number) {
    if (this.lite) return;
    const g = this.ctx!.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07, t + dur); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.05); g.connect(this.out!);
    const bp = this.filt("bandpass", 500, 3, g); bp.frequency.exponentialRampToValueAtTime(5200, t + dur);
    this.noiseAt(t, dur + 0.05, bp);
  }
  private crackle(t: number, dur: number) { const g = this.env(t, 0.01, dur, 0.012, this.out!); this.noiseAt(t, dur, this.filt("bandpass", 3200, 0.5, g)); }
}
