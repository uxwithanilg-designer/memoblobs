// Boulevard Blitz's score: street-racing music played live through the site's sound engine (no music files). Every
// city has its own sound: outrun synthwave on the bay, desert rock on the mesa, trance in the snow, eurobeat on the
// petal hills, moombahton in the delta, garage punk in the brick quarter, electro house on the strip, big-beat breaks
// on the docks, drift phonk downtown, drum and bass on the stormy coast, industrial techno in the yards and future bass
// in the city of tomorrow. Each stage and each job seeds its own key, chords and melody; the song runs in sections (verse,
// drive, verse, breakdown) and its melody mutates every lap, so it never plays the same way twice. Crew fights and
// bosses play hotter and faster; the menu plays a calm version.
import { audio } from "@/lib/audio";
import { isPhone } from "@/lib/perf";
import type { Band } from "./cities";

export interface Score { band: Band; bpm: number; root: number; seed: number; heat: 0 | 1 | 2 }
type Lead = "saw" | "square" | "brass" | "pluck" | "bell" | "guitar" | "strings" | "flute" | "steel" | "trumpet" | "glitch" | "organ";
type Bass = "sub" | "saw" | "reese" | "wobble" | "pluck" | "fm" | "walk";
interface Style {
  scale: number[]; lead: Lead; lead2: Lead; bass: Bass; bassPat: string; pad: "strings" | "synth" | "organ" | "none";
  kick: string; snare: string; hat: string; perc?: string; percKind?: "clave" | "cowbell" | "taiko" | "shaker" | "rim" | "tom";
  swing: number; stab?: Lead; arp?: boolean; progs: number[][]; rhythm: string[];
}
const MIN = [0, 2, 3, 5, 7, 8, 10], MAJ = [0, 2, 4, 5, 7, 9, 11], DOR = [0, 2, 3, 5, 7, 9, 10], MIX = [0, 2, 4, 5, 7, 9, 10];
const DARK = [[0, 5, 6, 4], [0, 3, 5, 4], [0, 6, 5, 3], [0, 5, 3, 6], [0, 2, 5, 4]], BRIGHT = [[0, 4, 5, 3], [0, 5, 3, 4], [3, 4, 0, 5], [0, 3, 4, 3]];
// 16-step patterns: x = hit, o = soft hit, . = rest
const S: Record<Band, Style> = {
  // Palm Vista Bay: outrun synthwave
  citypop: { scale: MIN, lead: "saw", lead2: "bell", bass: "saw", bassPat: "x.x.x.x.x.x.x.x.", pad: "synth", kick: "x...x...x...x...", snare: "....x.......x...", hat: "..x...x...x...x.", swing: 0, stab: "brass", arp: true, progs: DARK, rhythm: ["x..x..x.x...x...", "x...x..x..x.x..."] },
  // Dustline Mesa: desert stoner rock
  bluegrass: { scale: MIX, lead: "guitar", lead2: "organ", bass: "walk", bassPat: "x..x..x.x..x..x.", pad: "none", kick: "x.....x.x.......", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", perc: "x...x...x...x...", percKind: "tom", swing: 0.05, progs: DARK, rhythm: ["x.x.x...x.xx....", "xx..x.x.x...x..."] },
  // Glacier Heights: uplifting trance
  anthem: { scale: MIN, lead: "saw", lead2: "strings", bass: "pluck", bassPat: "..x...x...x...x.", pad: "strings", kick: "x...x...x...x...", snare: "....x.......x...", hat: "..x...x...x...x.", perc: "x.xxx.xxx.xxx.xx", percKind: "shaker", swing: 0, arp: true, progs: DARK, rhythm: ["x.x.x.x.x.x.x...", "x..x..x.x..x..x."] },
  // Petal Point: eurobeat
  jpop: { scale: MIN, lead: "square", lead2: "saw", bass: "saw", bassPat: "x.x.x.x.x.x.x.x.", pad: "synth", kick: "x...x...x...x...", snare: "....x.......x...", hat: "..x...x...x...x.", swing: 0, stab: "square", arp: true, progs: DARK, rhythm: ["xxx.x.x.xxx.x...", "x.xxx.x.x.xxx..."] },
  // Monsoon Delta: moombahton
  calypso: { scale: MIN, lead: "steel", lead2: "pluck", bass: "sub", bassPat: "x..x..x.x..x..x.", pad: "synth", kick: "x..x..x.x..x..x.", snare: "...x..x....x..x.", hat: "x.xxx.xxx.xxx.xx", perc: "..x...x...x...x.", percKind: "rim", swing: 0.08, progs: DARK, rhythm: ["x..x..x...x.x...", "x.x..x..x.x....."] },
  // Copperbell Quarter: garage punk
  rockabilly: { scale: MIX, lead: "guitar", lead2: "organ", bass: "walk", bassPat: "x.x.x.x.x.x.x.x.", pad: "none", kick: "x...x...x...x...", snare: "..x...x...x...x.", hat: "xxxxxxxxxxxxxxxx", swing: 0, progs: BRIGHT, rhythm: ["x.x.x.x.x...x...", "xx.x.x.xx.x....."] },
  // Lucky Seven Strip: electro house
  electro: { scale: MIN, lead: "glitch", lead2: "saw", bass: "reese", bassPat: "x..x..x.x..x..x.", pad: "synth", kick: "x...x...x...x...", snare: "....x.......x...", hat: "..x...x...x...x.", perc: "x.x.x.x.x.x.x.x.", percKind: "shaker", swing: 0, arp: true, progs: DARK, rhythm: ["x...x.x...x.x...", "x.x..x...x.x...."] },
  // Cranebay Docks: big beat breaks
  skapunk: { scale: DOR, lead: "organ", lead2: "brass", bass: "fm", bassPat: "x.....x.x.....x.", pad: "organ", kick: "x.....x...x.....", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", perc: "...x.......x....", percKind: "cowbell", swing: 0.08, stab: "brass", progs: DARK, rhythm: ["x.x...x.x..x....", "x...x.x.x.x....."] },
  // Apex Central: drift phonk
  afrobeat: { scale: MIN, lead: "bell", lead2: "glitch", bass: "sub", bassPat: "x.....x.x.......", pad: "none", kick: "x.....x.x.......", snare: "....x.......x...", hat: "xxx.xxx.xxx.xxx.", perc: "x..x..x.x..x..x.", percKind: "cowbell", swing: 0, progs: DARK, rhythm: ["x..x..x.x..x....", "x.x.x...x..x.x.."] },
  // Thunder Cove: drum and bass
  surf: { scale: MIN, lead: "saw", lead2: "strings", bass: "wobble", bassPat: "x.........x.....", pad: "strings", kick: "x.........x.....", snare: "....x.......x...", hat: "xoxoxoxoxoxoxoxo", perc: "..x.......x..x..", percKind: "rim", swing: 0, arp: true, progs: DARK, rhythm: ["x.x...x...x.x...", "x...x.x.x...x..."] },
  // Ironbrick Yards: industrial techno
  lofi: { scale: MIN, lead: "glitch", lead2: "square", bass: "saw", bassPat: "x.x.x.x.x.x.x.x.", pad: "synth", kick: "x...x...x...x...", snare: "........x.......", hat: "..x...x...x...x.", perc: "x..x..x...x..x..", percKind: "taiko", swing: 0, progs: DARK, rhythm: ["x...x...x.x.x...", "x.x.x.x.....x..."] },
  // Hyperion City: future bass
  bossa: { scale: MAJ, lead: "pluck", lead2: "bell", bass: "sub", bassPat: "x.....x...x.....", pad: "synth", kick: "x......x..x.....", snare: "....x.......x...", hat: "x.x.x.xxx.x.x.xx", perc: "......x.......x.", percKind: "clave", swing: 0.04, stab: "saw", arp: true, progs: BRIGHT, rhythm: ["x..x..x...x.x...", "x.x...x.x.x....."] },
};
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
function rng(seed: number) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return (s >>> 8) / 16777216; }; }

export class RrMusic {
  private ctx: AudioContext | null = null; private out: GainNode | null = null; private rev: GainNode | null = null; private noise: AudioBuffer | null = null;
  private timer = 0; private next = 0; private step = 0; private sps = 0.12; private lite = false;
  private score: Score | null = null; private key = ""; private st: Style = S.citypop;
  private progA: number[] = []; private progB: number[] = []; private melA: (number | null)[] = []; private melB: (number | null)[] = []; private lap = -1;
  playing = false;

  menu(band: Band = "citypop") { this.play({ band, bpm: 104, root: 50, seed: 4242, heat: 0 }); }
  play(s: Score) {
    const key = `${s.band}-${s.seed}-${s.heat}`;
    if (key === this.key && this.playing) return;
    this.stop(0.5);
    this.key = key; this.score = s; this.st = S[s.band] ?? S.citypop;
    this.sps = 60 / (s.bpm * (s.heat === 2 ? 1.06 : s.heat === 0 ? 0.86 : 1)) / 4;
    this.lap = -1; this.compose(0);
    this.start();
  }
  /** chords and melodies for one lap of the song (32 bars); each lap mutates the last */
  private compose(lap: number) {
    if (lap === this.lap) return; this.lap = lap;
    const s = this.score!, R = rng(s.seed * 31 + lap * 977 + 5), st = this.st;
    this.progA = st.progs[Math.floor(R() * st.progs.length)]; this.progB = st.progs[Math.floor(R() * st.progs.length)];
    const phrase = (lift: number) => {
      const rh = st.rhythm[Math.floor(R() * st.rhythm.length)], rh2 = st.rhythm[Math.floor(R() * st.rhythm.length)];
      const m: (number | null)[] = []; let deg = [0, 2, 4, 7][Math.floor(R() * 4)] + lift;
      for (let bar = 0; bar < 2; bar++) for (let i = 0; i < 16; i++) {
        const r = (bar === 0 ? rh : rh2)[i];
        if (r === "x") { m.push(deg); deg += [-1, 1, 2, -2, 1, 3, -1, 0][Math.floor(R() * 8)]; if (deg > 9 + lift) deg -= 3; if (deg < -2) deg += 3; } else m.push(null);
      }
      // the answer ends on the chord's root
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
    this.out.gain.setTargetAtTime(this.score?.heat === 0 ? 0.48 : 0.62, c.currentTime + 0.05, 0.4);
    const ro = audio.reverbOut; this.rev = c.createGain(); this.rev.gain.value = this.lite ? 0 : 0.26; this.out.connect(this.rev); if (ro) this.rev.connect(ro);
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
    const bar = Math.floor(i / 16), s = i % 16, lapBar = bar % 32, section = Math.floor(lapBar / 8); // 0 verse, 1 drive, 2 verse, 3 breakdown
    this.compose(Math.floor(bar / 32));
    const drive = section === 1 || (heat === 2 && section !== 3), brk = section === 3 && heat !== 2;
    const ch = (drive ? this.progB : this.progA)[bar % 4];
    const root = this.note(ch, -1), third = this.note(ch + 2, -1), fifth = this.note(ch + 4, -1);
    const hit = (p: string | undefined) => !!p && p[s] !== ".";
    const soft = (p: string) => p[s] === "o";
    // pads
    if (s === 0 && st.pad !== "none" && (heat > 0 || bar % 2 === 0)) this.pad([root + 12, third + 12, fifth + 12], t, sp * 16 * (heat === 0 ? 2 : 1) * 0.98, brk ? 0.03 : 0.022, st.pad);
    // the siren swell opens each drive section
    if (lapBar === 8 && s === 0 && heat > 0) this.swell(root + 24, t, sp * 16);
    if (lapBar % 8 === 7 && s === 8 && heat > 0) this.riser(t, sp * 8);
    // drums
    if (heat === 0) { if (s === 0 && bar % 2 === 0) this.kick(t, 0.5); if (s === 8) this.hat(t, 0.25, false); }
    else {
      if (hit(st.kick) && !(brk && s !== 0)) this.kick(t, soft(st.kick) ? 0.5 : 0.85);
      if (hit(st.snare) && !brk) this.snare(t, soft(st.snare) ? 0.35 : 0.7);
      if ((hit(st.hat) || (heat === 2 && s % 2 === 1)) && !(brk && s % 4 !== 2)) this.hat(t, soft(st.hat) ? 0.25 : 0.45, s === 14 && drive);
      if (st.perc && hit(st.perc) && !this.lite) this.perc(st.percKind!, t, root);
      if (drive && s === 15 && bar % 4 === 3) { this.snare(t, 0.5); this.snare(t + sp * 0.5, 0.6); }
    }
    // bass
    if (hit(st.bassPat) && !(brk && s % 8 !== 0) && heat > 0) this.bass(st.bass, s % 8 === 6 && st.bass !== "sub" ? fifth - 12 : root - 12, t, sp * (st.bass === "sub" || st.bass === "wobble" ? 6 : 1.7), drive ? 0.085 : 0.07, s);
    else if (heat === 0 && s === 0) this.bass("sub", root - 12, t, sp * 14, 0.05, 0);
    // arpeggio
    if (st.arp && heat > 0 && !brk && (drive || s % 2 === 0)) { const seq = [root + 24, third + 24, fifth + 24, third + 36]; this.voice("square", seq[(drive ? s : s / 2) % 4], t, sp * 0.8, 0.012); }
    // stabs on the drive
    if (st.stab && drive && (s === 0 || s === 7 || s === 10) && bar % 2 === 0) for (const n of [root + 12, third + 12, fifth + 12]) this.voice(st.stab, n, t, sp * (s === 0 ? 2.5 : 1.2), 0.016);
    // the melody: a two-bar phrase and its answer
    const mel = drive ? this.melB : this.melA, k = (bar % 2) * 16 + s, d = mel[k];
    if (d !== null && (heat > 0 || s % 4 === 0) && !(brk && bar % 2 === 1)) {
      let len = 1; while (len < 4 && mel[(k + len) % 32] === null) len++;
      this.voice(drive ? st.lead2 === "bell" || st.lead2 === "pluck" ? st.lead : st.lead2 : st.lead, this.note(ch + d, drive ? 1 : 0) + 12, t, sp * len * 0.95, heat === 0 ? 0.028 : drive ? 0.046 : 0.04);
      if (drive && (st.lead2 === "bell" || st.lead2 === "pluck") && !this.lite) this.voice(st.lead2, this.note(ch + d, 2) + 12, t, sp * len * 0.8, 0.014);
    }
    if (heat === 2 && s === 12 && bar % 2 === 1) this.voice("brass", root + 12, t, sp * 3, 0.05);
  }

  // ---------------------------------------------------------------- instruments
  private env(t: number, a: number, d: number, peak: number, to: AudioNode) {
    const g = this.ctx!.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); g.connect(to); return g;
  }
  private osc(type: OscillatorType, f: number, t: number, end: number, to: AudioNode, det = 0) { const o = this.ctx!.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(to); o.start(t); o.stop(end); return o; }
  private noiseAt(t: number, dur: number, to: AudioNode) { const n = this.ctx!.createBufferSource(); n.buffer = this.noise; n.connect(to); n.start(t, Math.random() * 0.6); n.stop(t + dur); return n; }
  private filt(type: BiquadFilterType, f: number, q: number, to: AudioNode) { const b = this.ctx!.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; }
  private kick(t: number, v: number) {
    const c = this.ctx!, o = c.createOscillator(), g = this.env(t, 0.004, 0.32, 0.9 * v, this.out!);
    o.type = "sine"; o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14); o.connect(g); o.start(t); o.stop(t + 0.4);
  }
  private snare(t: number, v: number) {
    const g = this.env(t, 0.002, 0.18, 0.5 * v, this.out!); this.noiseAt(t, 0.22, this.filt("bandpass", 2200, 0.8, g));
    const g2 = this.env(t, 0.002, 0.09, 0.3 * v, this.out!); this.osc("triangle", 190, t, t + 0.12, g2);
  }
  private hat(t: number, v: number, open: boolean) { const g = this.env(t, 0.001, open ? 0.22 : 0.045, 0.22 * v, this.out!); this.noiseAt(t, open ? 0.25 : 0.06, this.filt("highpass", 7600, 0.7, g)); }
  private perc(kind: NonNullable<Style["percKind"]>, t: number, root: number) {
    switch (kind) {
      case "clave": { const g = this.env(t, 0.001, 0.07, 0.12, this.out!); this.osc("sine", 2500, t, t + 0.09, g); break; }
      case "cowbell": { const g = this.env(t, 0.001, 0.12, 0.08, this.out!), b = this.filt("bandpass", 800, 2, g); this.osc("square", 540, t, t + 0.14, b); this.osc("square", 800, t, t + 0.14, b); break; }
      case "rim": { const g = this.env(t, 0.001, 0.04, 0.12, this.out!); this.noiseAt(t, 0.05, this.filt("bandpass", 3400, 3, g)); break; }
      case "shaker": { const g = this.env(t, 0.01, 0.05, 0.07, this.out!); this.noiseAt(t, 0.07, this.filt("highpass", 5200, 0.6, g)); break; }
      case "taiko": case "tom": {
        const c = this.ctx!, o = c.createOscillator(), g = this.env(t, 0.003, kind === "taiko" ? 0.5 : 0.25, kind === "taiko" ? 0.5 : 0.32, this.out!);
        const f0 = kind === "taiko" ? 110 : mtof(root + 12); o.type = "sine"; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 0.6, t + 0.2); o.connect(g); o.start(t); o.stop(t + 0.6);
        if (kind === "taiko") { const g2 = this.env(t, 0.002, 0.08, 0.2, this.out!); this.noiseAt(t, 0.1, this.filt("lowpass", 900, 0.7, g2)); }
        break;
      }
    }
  }
  private bass(kind: Bass, m: number, t: number, dur: number, v: number, s: number) {
    const f = mtof(m), end = t + dur + 0.1;
    switch (kind) {
      case "sub": { const g = this.env(t, 0.008, dur, v * 1.3, this.out!); this.osc("sine", f, t, end, g); break; }
      case "pluck": case "walk": { const g = this.env(t, 0.005, dur * 0.8, v * 1.1, this.out!); const lp = this.filt("lowpass", 900, 1, g); this.osc("triangle", kind === "walk" && s % 8 === 4 ? f * 1.5 : f, t, end, lp); this.osc("sine", f / 2, t, end, g); break; }
      case "saw": { const g = this.env(t, 0.005, dur * 0.9, v * 0.8, this.out!), lp = this.filt("lowpass", 600, 4, g); lp.frequency.setValueAtTime(1400, t); lp.frequency.exponentialRampToValueAtTime(300, t + dur); this.osc("sawtooth", f, t, end, lp); break; }
      case "reese": { const g = this.env(t, 0.02, dur, v * 0.75, this.out!), lp = this.filt("lowpass", 520, 2, g); this.osc("sawtooth", f, t, end, lp, -14); if (!this.lite) this.osc("sawtooth", f, t, end, lp, 14); this.osc("sine", f / 2, t, end, g); break; }
      case "wobble": {
        const c = this.ctx!, g = this.env(t, 0.01, dur, v * 0.9, this.out!), lp = this.filt("lowpass", 400, 7, g);
        const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = (1 / this.sps) / (s === 8 ? 2 : 4); lg.gain.value = 700; lfo.connect(lg); lg.connect(lp.frequency); lfo.start(t); lfo.stop(end);
        this.osc("sawtooth", f, t, end, lp); this.osc("square", f / 2, t, end, lp); break;
      }
      case "fm": {
        const c = this.ctx!, g = this.env(t, 0.004, dur * 0.7, v, this.out!), car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain();
        car.frequency.value = f; mod.frequency.value = f * 2; mg.gain.setValueAtTime(f * 3, t); mg.gain.exponentialRampToValueAtTime(f * 0.2, t + dur); mod.connect(mg); mg.connect(car.frequency); car.connect(g);
        car.start(t); mod.start(t); car.stop(end); mod.stop(end); break;
      }
    }
  }
  private voice(kind: Lead, m: number, t: number, dur: number, v: number) {
    const c = this.ctx!, f = mtof(m), end = t + dur + 0.35;
    switch (kind) {
      case "saw": { const g = this.env(t, 0.01, dur, v, this.out!), lp = this.filt("lowpass", 2800, 1, g); this.osc("sawtooth", f, t, end, lp, -8); if (!this.lite) this.osc("sawtooth", f, t, end, lp, 8); break; }
      case "square": { const g = this.env(t, 0.005, dur * 0.9, v * 0.8, this.out!); this.osc("square", f, t, end, this.filt("lowpass", 3200, 1, g)); break; }
      case "brass": case "trumpet": {
        const g = this.env(t, kind === "trumpet" ? 0.02 : 0.04, dur, v, this.out!), lp = this.filt("lowpass", 900, 2, g);
        lp.frequency.setValueAtTime(700, t); lp.frequency.linearRampToValueAtTime(kind === "trumpet" ? 3600 : 2600, t + 0.06); lp.frequency.exponentialRampToValueAtTime(1100, t + dur);
        this.osc(kind === "trumpet" ? "square" : "sawtooth", f, t, end, lp); if (!this.lite && kind === "brass") this.osc("sawtooth", f, t, end, lp, 10); break;
      }
      case "pluck": { const g = this.env(t, 0.002, Math.min(0.4, dur), v, this.out!); this.osc("triangle", f, t, end, g); this.osc("sine", f * 2, t, t + 0.15, this.env(t, 0.002, 0.08, v * 0.4, this.out!)); break; }
      case "bell": { const g = this.env(t, 0.002, dur + 0.5, v * 0.8, this.out!); this.osc("sine", f, t, end + 0.4, g); this.osc("sine", f * 2.76, t, t + 0.4, this.env(t, 0.002, 0.3, v * 0.25, this.out!)); break; }
      case "guitar": {
        // a twangy western guitar: bright attack, quick fall, a little bend into the note
        const g = this.env(t, 0.003, Math.min(0.9, dur * 1.4), v * 1.1, this.out!), lp = this.filt("lowpass", 4200, 2, g); lp.frequency.exponentialRampToValueAtTime(900, t + 0.35);
        const o = this.osc("sawtooth", f * 0.97, t, end, lp); o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
        if (!this.lite) { const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 6; vg.gain.value = f * 0.006; vib.connect(vg); vg.connect(o.frequency); vib.start(t + 0.15); vib.stop(end); }
        break;
      }
      case "strings": {
        const g = this.env(t, 0.08, dur, v * 0.8, this.out!), lp = this.filt("lowpass", 2400, 0.8, g);
        const o = this.osc("sawtooth", f, t, end, lp, -6); if (!this.lite) this.osc("sawtooth", f, t, end, lp, 6);
        const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 5.4; vg.gain.value = f * 0.005; vib.connect(vg); vg.connect(o.frequency); vib.start(t + 0.1); vib.stop(end);
        break;
      }
      case "flute": {
        const g = this.env(t, 0.05, dur, v * 1.1, this.out!), o = this.osc("sine", f, t, end, g);
        const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 5; vg.gain.value = f * 0.009; vib.connect(vg); vg.connect(o.frequency); vib.start(t + 0.12); vib.stop(end);
        if (!this.lite) { const ng = this.env(t, 0.02, dur * 0.6, v * 0.25, this.out!); this.noiseAt(t, dur, this.filt("bandpass", f * 2, 4, ng)); }
        break;
      }
      case "steel": { const g = this.env(t, 0.002, Math.min(0.6, dur * 1.2), v, this.out!); this.osc("sine", f, t, end, g); this.osc("sine", f * 2, t, end, this.env(t, 0.002, 0.25, v * 0.35, this.out!)); this.osc("sine", f * 3.02, t, t + 0.2, this.env(t, 0.002, 0.1, v * 0.18, this.out!)); break; }
      case "glitch": {
        const g = this.env(t, 0.003, dur * 0.8, v * 0.7, this.out!), o = this.osc("square", f, t, end, this.filt("bandpass", f * 3, 1.5, g));
        o.frequency.setValueAtTime(f * 2, t); o.frequency.setValueAtTime(f, t + 0.03); if (dur > this.sps * 1.5) o.frequency.setValueAtTime(f * 1.5, t + dur * 0.5);
        break;
      }
      case "organ": { const g = this.env(t, 0.01, dur, v * 0.6, this.out!); this.osc("sine", f, t, end, g); this.osc("sine", f * 2, t, end, g); if (!this.lite) this.osc("sine", f * 3, t, end, g); break; }
    }
  }
  private pad(notes: number[], t: number, dur: number, v: number, kind: "strings" | "synth" | "organ") {
    const g = this.ctx!.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + Math.min(0.6, dur * 0.3)); g.gain.setValueAtTime(v, t + dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + dur); g.connect(this.out!);
    const lp = this.filt("lowpass", kind === "organ" ? 1800 : 1300, 0.7, g);
    for (const n of notes) { this.osc(kind === "organ" ? "sine" : "sawtooth", mtof(n), t, t + dur + 0.05, lp, -7); if (!this.lite && kind !== "organ") this.osc("sawtooth", mtof(n), t, t + dur + 0.05, lp, 7); }
  }
  /** the signature: a filtered saw "rev" that climbs a fifth and drops, like a gear change, into the drive */
  private swell(m: number, t: number, dur: number) {
    const c = this.ctx!;
    for (let k = 0; k < 3; k++) {
      const at = t + (k * dur) / 6, f0 = mtof(m - 12 + k * 7);
      const g = this.env(at, 0.01, dur / 6, 0.03, this.out!), lp = this.filt("lowpass", 900 + k * 600, 4, g);
      const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f0 * 1.5, at + dur / 6); o.connect(lp); o.start(at); o.stop(at + dur / 6 + 0.05);
    }
  }
  private riser(t: number, dur: number) {
    if (this.lite) return;
    const c = this.ctx!, g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + dur); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.05); g.connect(this.out!);
    const bp = this.filt("bandpass", 400, 3, g); bp.frequency.exponentialRampToValueAtTime(6000, t + dur);
    this.noiseAt(t, dur + 0.05, bp); void c;
  }
}
