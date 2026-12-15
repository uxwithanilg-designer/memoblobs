// Skydart — the soundtrack, composed live with Web Audio (no music files). Every world has its own style — breezy
// chill-house over the meadows, a phrygian desert groove in the red canyon, tropical house on the islands, plucked
// koto and taiko in the bamboo mist, crystal bells in the ice caves, lo-fi beats in the amber woods, dreamy synths
// under the lanterns, drumstep at the volcano, euphoric trance over the clouds, synthwave on the neon rooftops, a
// folk jig on the blossom hills, chiptune in origami town, spacey pads on the moon, epic brass in the golden spires —
// and every stage seeds a new song in its style: its own chords, bass line, arpeggio, lead melody and tempo, so the
// music doesn't repeat from flight to flight. The Origami Dragons get hybrid orchestral battle music. The song
// breathes with the flight: calm at the start, the full groove once you're gliding, and in the last stretch, in a
// wind stream, while boosting or when the storm is close the filter opens and the arps and the high lead come in.
import { audio } from "@/lib/audio";
import { isPhone } from "@/lib/perf";
import { Rng } from "./core";
import type { Band, Mode } from "./worlds";

const SCALE: Record<Mode | "hmin", number[]> = {
  maj: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 10], dor: [0, 2, 3, 5, 7, 9, 10], mix: [0, 2, 4, 5, 7, 9, 10],
  lyd: [0, 2, 4, 6, 7, 9, 11], phr: [0, 1, 3, 5, 7, 8, 10], hmin: [0, 2, 3, 5, 7, 8, 11], pent: [0, 2, 4, 7, 9],
};
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

type Lead = "saw" | "pulse" | "super" | "square" | "acid" | "bell" | "pluck" | "brass" | "cowbell" | "marimba" | "koto" | "keys" | "flute";
type Bass = "roll" | "reese" | "acid" | "pulse" | "tri" | "drive" | "slap" | "sub";
type Arp = "up" | "updown" | "gate" | "none";
// drums — k kick, s snare, c clap, h hat, o open hat, r rim, m metal hit, n noise burst, t taiko / low tom
interface Style { lead: Lead; bass: Bass; arp: Arp; pad: boolean; drums: string[]; bassPat: string; swing: number; oct: number; stab?: boolean }
const S: Record<Band, Style> = {
  chill: { lead: "pluck", bass: "sub", arp: "updown", pad: true, drums: ["k...k...k...k...", "....c.......c...", "..h...h...h...h.", "h.h.h.h.h.h.h.h."], bassPat: "x.....x...x.....", swing: 0.04, oct: 76 },
  desert: { lead: "pluck", bass: "sub", arp: "none", pad: true, drums: ["k.....k...k.....", "t..t....t..t.t..", "..r...r...r..r.r", "h.h.h.h.h.h.h.h."], bassPat: "x.....x...x..x..", swing: 0.06, oct: 74 },
  tropical: { lead: "marimba", bass: "sub", arp: "none", pad: true, drums: ["k...k...k...k...", "....c.......c...", "hhhhhhhhhhhhhhhh", "..r..r....r..r.."], bassPat: "x..x..x...x..x..", swing: 0.05, oct: 76 },
  koto: { lead: "koto", bass: "tri", arp: "none", pad: true, drums: ["t.......t...t...", "......r.......r.", "k.......k.......", "h...h...h...h..."], bassPat: "x.......x...x...", swing: 0.02, oct: 74 },
  crystal: { lead: "bell", bass: "pulse", arp: "up", pad: true, drums: ["k...k...k...k...", "....c.......c...", "h.h.h.h.h.h.h.h."], bassPat: "x.x.x.x.x.x.x.x.", swing: 0, oct: 78 },
  lofi: { lead: "keys", bass: "sub", arp: "none", pad: true, drums: ["k......kk.k.....", "....s.......s...", "h.h.h.h.h.h.h.hh"], bassPat: "x.....x...x.....", swing: 0.14, oct: 74 },
  dream: { lead: "bell", bass: "sub", arp: "up", pad: true, drums: ["k.......k.......", "....c.......c...", "..h...h...h...h."], bassPat: "x.......x...x...", swing: 0, oct: 76 },
  drumstep: { lead: "saw", bass: "reese", arp: "none", pad: true, drums: ["k.........k.....", "....s.......s...", "hhhhhhhhhhhhhhhh", "......k.......k."], bassPat: "x.......x..x....", swing: 0, oct: 74 },
  euphoric: { lead: "super", bass: "roll", arp: "updown", pad: true, drums: ["k...k...k...k...", "..o...o...o...o.", "....c.......c...", "hhhhhhhhhhhhhhhh"], bassPat: "..x...x...x...x.", swing: 0, oct: 76, stab: true },
  synthwave: { lead: "pulse", bass: "roll", arp: "gate", pad: true, drums: ["k...k...k...k...", "....s.......s...", "hhhhhhhhhhhhhhhh"], bassPat: "xxxxxxxxxxxxxxxx", swing: 0, oct: 72 },
  folk: { lead: "flute", bass: "tri", arp: "none", pad: false, drums: ["t..t..t..t..t..t", "k.....k.....k...", "h.hh.hh.hh.hh.hh"], bassPat: "x..x..x..x..x..x", swing: 0.12, oct: 76 },
  chiptune: { lead: "square", bass: "pulse", arp: "up", pad: false, drums: ["k...k...k...k...", "....n.......n...", "h.h.h.h.h.h.h.h."], bassPat: "x.x.x.x.x.x.x.x.", swing: 0, oct: 76 },
  space: { lead: "bell", bass: "sub", arp: "updown", pad: true, drums: ["k.......k.......", "....c...........", "..h...h...h...h."], bassPat: "x.......x.......", swing: 0, oct: 76 },
  epic: { lead: "brass", bass: "drive", arp: "none", pad: true, drums: ["t..t..t.t..t.t..", "k.......k.......", "....m.......m...", "h.h.h.h.h.h.h.h."], bassPat: "x..x..x.x..x.x..", swing: 0, oct: 70 },
  boss: { lead: "brass", bass: "drive", arp: "updown", pad: true, drums: ["k.kk..k.k.kk..k.", "t...t...t...t.t.", "....s.......s...", "hhhhhhhhhhhhhhhh"], bassPat: "xxxxxxxxxxxxxxxx", swing: 0, oct: 70 },
};
const PROGS: Record<"major" | "minor", number[][]> = {
  major: [[0, 4, 5, 3], [0, 5, 3, 4], [5, 3, 0, 4], [0, 3, 5, 4], [3, 4, 5, 5]],
  minor: [[0, 5, 2, 6], [0, 6, 5, 6], [0, 3, 6, 5], [0, 5, 6, 4], [5, 6, 0, 0], [0, 2, 5, 6]],
};

export interface SongSpec { seed: number; band: Band; root: number; mode: Mode; bpm: number; mood: "title" | "play" | "boss" }
interface Song { spec: SongSpec; st: Style; scale: number[]; root: number; spb: number; prog: number[]; progB: number[]; motifA: (number | null)[]; motifB: (number | null)[]; arpOrder: number[]; bars: number }

export class SdMusic {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private lp: BiquadFilterNode | null = null;
  private pump: GainNode | null = null;
  private bus: { lead: AudioNode; bass: AudioNode; chord: AudioNode; drums: AudioNode; arp: AudioNode } | null = null;
  private echo: DelayNode[] = [];
  private noise: AudioBuffer | null = null;
  private pulse: PeriodicWave | null = null;
  private drive: WaveShaperNode | null = null;
  private song: Song | null = null;
  private t0 = 0; private step = 0; private timer = 0;
  private vol = 1.15;
  private energy = 0.5; private energyTo = 0.5;
  private paused = false;

  private ensure(): boolean {
    if (this.ctx && this.out) return true;
    const c = audio.ensure();
    const dest = audio.musicOut;
    if (!c || !dest) return false;
    this.ctx = c;
    this.out = c.createGain(); this.out.gain.value = 0.0001;
    this.lp = c.createBiquadFilter(); this.lp.type = "lowpass"; this.lp.frequency.value = 6000; this.lp.Q.value = 0.9;
    this.out.connect(this.lp); this.lp.connect(dest);
    const pan = (p: number, g: number, to: AudioNode) => { const n = c.createStereoPanner(); n.pan.value = p; const gg = c.createGain(); gg.gain.value = g; gg.connect(n); n.connect(to); return gg; };
    // the pads and the arps go through a gain the kick pumps
    this.pump = c.createGain(); this.pump.gain.value = 1; this.pump.connect(this.out);
    this.bus = { lead: pan(0.1, 0.2, this.out), bass: pan(0, 0.34, this.out), chord: pan(-0.15, 0.13, this.pump), drums: pan(0, 0.5, this.out), arp: pan(0.25, 0.12, this.pump) };
    // a ping-pong echo on the lead and the arps: left, then right
    const dl = c.createDelay(1), dr = c.createDelay(1), fb = c.createGain(), lpf = c.createBiquadFilter(), pl = c.createStereoPanner(), pr = c.createStereoPanner(), wet = c.createGain();
    dl.delayTime.value = 0.375; dr.delayTime.value = 0.375; fb.gain.value = 0.34; lpf.type = "lowpass"; lpf.frequency.value = 3600; wet.gain.value = 0.32;
    pl.pan.value = -0.85; pr.pan.value = 0.85;
    dl.connect(lpf); lpf.connect(pl); pl.connect(wet); lpf.connect(dr); dr.connect(pr); pr.connect(wet); dr.connect(fb); fb.connect(dl); wet.connect(this.out);
    this.bus.lead.connect(dl); this.bus.arp.connect(dl);
    this.echo = [dl, dr];
    // drive for the industrial bass
    this.drive = c.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(x * 3.2); }
    this.drive.curve = curve; this.drive.connect(this.bus.bass);
    const len = c.sampleRate;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const re = [0], im = [0];
    for (let k = 1; k < 24; k++) { re.push((2 / (k * Math.PI)) * Math.sin(k * Math.PI * 0.25)); im.push(0); }
    this.pulse = c.createPeriodicWave(new Float32Array(re), new Float32Array(im));
    return true;
  }

  play(spec: SongSpec) {
    if (!this.ensure()) return;
    const c = this.ctx!;
    this.song = compose(spec);
    // the echo follows the tempo (a dotted eighth)
    for (const d of this.echo) d.delayTime.setValueAtTime(Math.min(0.9, this.song.spb * 0.75), c.currentTime);
    if (this.timer) window.clearInterval(this.timer);
    const now = c.currentTime;
    this.out!.gain.cancelScheduledValues(now);
    this.out!.gain.setValueAtTime(Math.max(0.0001, this.out!.gain.value), now);
    this.out!.gain.linearRampToValueAtTime(0.0001, now + 0.3);
    this.out!.gain.linearRampToValueAtTime(this.paused ? 0.0001 : this.vol, now + 1.4);
    this.t0 = now + 0.35; this.step = 0;
    this.timer = window.setInterval(() => this.schedule(), isPhone() ? 50 : 25);
    this.schedule();
  }
  /** how hard the music drives: 0.3 calm .. 1 everything in, the filter wide open */
  intensity(k: number) { this.energyTo = Math.max(0, Math.min(1, k)); }
  duck(sec: number) {
    if (!this.ctx || !this.out || this.paused) return;
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(Math.max(0.0001, this.out.gain.value), now);
    this.out.gain.linearRampToValueAtTime(0.15, now + 0.1);
    this.out.gain.linearRampToValueAtTime(this.vol, now + sec);
  }
  pause(on: boolean) {
    if (on === this.paused) return;
    this.paused = on;
    if (!this.ctx || !this.out) return;
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setTargetAtTime(on ? 0.0001 : this.vol, now, 0.08);
    if (!on && this.song) { this.t0 = now + 0.1; this.step = 0; }
  }
  stop(fade = 0.4) {
    if (this.timer) { window.clearInterval(this.timer); this.timer = 0; }
    if (!this.ctx || !this.out) return;
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(Math.max(0.0001, this.out.gain.value), now);
    this.out.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.05, fade));
    this.song = null;
  }
  dispose() {
    this.stop(0.2);
    const o = this.out, l = this.lp;
    window.setTimeout(() => { try { o?.disconnect(); l?.disconnect(); } catch { /* gone */ } }, 500);
    this.out = null; this.lp = null; this.ctx = null; this.bus = null;
  }

  private schedule() {
    const c = this.ctx, s = this.song;
    if (!c || !s || !this.bus || this.paused) return;
    if (c.state !== "running") { this.t0 = c.currentTime + 0.1; this.step = 0; return; }
    // the energy glides; the filter opens with it
    this.energy += (this.energyTo - this.energy) * 0.06;
    this.lp!.frequency.setTargetAtTime(1400 + Math.pow(this.energy, 1.6) * 15000, c.currentTime, 0.4);
    const ahead = isPhone() ? 0.5 : 0.18;
    const st = s.spb / 4;
    while (this.t0 + this.step * st < c.currentTime + ahead) {
      const t = this.t0 + this.step * st + (this.step % 2 === 1 ? s.st.swing * st : 0);
      if (t > c.currentTime - 0.05) this.note(s, this.step, t, st);
      this.step++;
    }
  }

  private note(s: Song, n: number, t: number, st: number) {
    const sx = n % 16, barN = Math.floor(n / 16), bar = barN % s.bars;
    // sections: 0-3 intro, 4-11 groove (A, then A/B), 12-15 break and rise
    const sec = bar < 4 ? 0 : bar < 12 ? 1 : 2;
    const prog = sec === 2 ? s.progB : s.prog;
    const deg = prog[bar % prog.length];
    const chordRoot = s.root + degree(s.scale, deg);
    const B = this.bus!, mood = s.spec.mood, Y = s.st, e = this.energy;
    const title = mood === "title";
    // drums: calm keeps the kick and one more line; the break drops the kick for 2 bars and builds a roll
    const brk = sec === 2 && bar >= 14;
    for (let li = 0; li < Y.drums.length; li++) {
      const ch = Y.drums[li][sx];
      if (ch === ".") continue;
      if (title && li > 1) continue;
      if (e < 0.4 && li > 1) continue;
      if (e < 0.7 && li > 2 && sx % 4 !== 2) continue;
      if (brk && ch === "k") continue;
      if (ch === "k") { this.kick(t, mood === "boss" ? 1 : 0.9); if (Y.pad || Y.arp !== "none") this.duckPump(t, st); }
      else if (ch === "s") this.snare(t, 0.5);
      else if (ch === "c") this.noiseHit(t, 0.4, "bandpass", 1500, 0.12);
      else if (ch === "h") this.noiseHit(t, sx % 4 === 2 ? 0.16 : 0.1, "highpass", 8000, 0.03);
      else if (ch === "o") this.noiseHit(t, 0.13, "highpass", 6800, 0.16);
      else if (ch === "r") this.tone(B.drums, "square", 1800, t, 0.015, sx % 4 === 0 ? 0.1 : 0.05, 0);
      else if (ch === "m") { this.noiseHit(t, 0.22, "bandpass", 3400, 0.09); this.tone(B.drums, "square", 410, t, 0.06, 0.08, 0, 0.7); }
      else if (ch === "n") this.noiseHit(t, 0.35, "lowpass", 4000, 0.07);
      else if (ch === "t") this.tom(t, sx % 4 === 0 ? 0.8 : 0.55);
    }
    // the build in the last bar of the break: a snare roll that rises
    if (brk && bar === 15 && !title && (sx % 2 === 0 || sx > 8)) this.snare(t, 0.15 + (sx / 16) * 0.4);
    if (brk && bar === 15 && sx === 0 && !title) this.riser(t, s.spb * 4);
    // bass
    if (Y.bassPat[sx] === "x" && !(brk && sx % 4 !== 0)) {
      const oct = Y.bass === "roll" && sx % 4 !== 0 ? 12 : 0;
      this.bass(Y.bass, mtof(chordRoot - 24 + oct), t, Y.bass === "reese" || Y.bass === "sub" ? st * 3.5 : st * 0.9, sx);
    }
    // pads and stabs
    const tri = [0, 2, 4].map((k) => s.root + degree(s.scale, deg + k));
    if (Y.pad && sx === 0) for (const m of tri) this.padNote(mtof(m), t, s.spb * 4 * 0.98, mood === "boss");
    if (Y.stab && !title && e > 0.45 && (Y.bassPat === "..x...x...x...x." ? sx % 4 === 2 : sx === 6 || sx === 14)) for (const m of tri) this.tone(B.chord, "sawtooth", mtof(m + 12), t, st * 0.8, 0.16, 0, 0, 2600);
    if (title && sec === 0) return;
    // the arpeggio comes in with the energy
    if (Y.arp !== "none" && e > 0.62 && !brk) {
      const tones = [0, 2, 4, 7].map((k) => degree(s.scale, deg + k));
      const i = s.arpOrder[sx % s.arpOrder.length];
      const gate = Y.arp === "gate" ? sx % 2 === 0 : true;
      if (gate) this.tone(B.arp, Y.lead === "square" ? "square" : "sawtooth", mtof(s.root + 12 + tones[i % 4] + (i >= 4 ? 12 : 0)), t, st * 0.7, 0.22 * Math.min(1, (e - 0.55) * 3), 0, 0, 2200 + e * 3000);
    }
    // the lead: silent in the intro and when calm; an octave up at full energy
    if (sec === 0 || e < 0.5) return;
    const motif = sec === 2 ? s.motifB : Math.floor(bar / 2) % 4 === 3 ? s.motifB : s.motifA;
    const idx = (bar % 2) * 16 + sx;
    const stp = motif[idx % motif.length];
    if (stp === null || stp === undefined) return;
    let len = 1;
    while (idx + len < motif.length && motif[idx + len] === null && len < 6) len++;
    const m = Y.oct + (s.root % 12) - 60 + degree(s.scale, stp) + (e > 0.92 ? 12 : 0);
    this.lead(Y.lead, mtof(m), t, st * len * 0.9);
  }

  // ---------------------------------------------------------------- voices
  private tone(dest: AudioNode, type: OscillatorType | "pulse", f: number, t: number, dur: number, vel: number, attack: number, drop = 0, cutoff = 0, q = 0.7) {
    const c = this.ctx!;
    const o = c.createOscillator();
    if (type === "pulse" && this.pulse) o.setPeriodicWave(this.pulse); else o.type = type as OscillatorType;
    o.frequency.setValueAtTime(f, t);
    if (drop) o.frequency.exponentialRampToValueAtTime(f * drop, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.004 + attack);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vel * 0.3), t + Math.max(0.02, dur));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.06);
    if (cutoff) { const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = cutoff; lp.Q.value = q; o.connect(lp); lp.connect(g); } else o.connect(g);
    g.connect(dest);
    o.start(t); o.stop(t + dur + 0.1);
  }
  private lead(kind: Lead, f: number, t: number, dur: number) {
    const B = this.bus!.lead, c = this.ctx!;
    switch (kind) {
      case "saw": this.tone(B, "sawtooth", f, t, dur, 0.26, 0.01, 0, 3000); this.tone(B, "sawtooth", f * 1.007, t, dur, 0.18, 0.01, 0, 3000); break;
      case "super": for (const d of [-0.012, -0.004, 0.004, 0.012]) this.tone(B, "sawtooth", f * (1 + d), t, dur, 0.1, 0.01, 0, 4200); break;
      case "pulse": this.tone(B, "pulse", f, t, dur, 0.3, 0.01, 0, 3400); break;
      case "square": this.tone(B, "square", f, t, dur, 0.18, 0, 0, 5000); break;
      case "pluck": this.tone(B, "sawtooth", f, t, Math.min(0.22, dur), 0.3, 0, 0, 1900, 4); break;
      case "bell": this.tone(B, "sine", f, t, Math.max(0.6, dur * 2), 0.32, 0); this.tone(B, "sine", f * 3.01, t, 0.3, 0.08, 0); break;
      case "brass": for (const d of [-0.006, 0, 0.006]) this.tone(B, "sawtooth", f * (1 + d), t, dur, 0.12, 0.05, 0, 1500 + this.energy * 1200, 1.2); this.tone(B, "sawtooth", f / 2, t, dur, 0.1, 0.06, 0, 900); break;
      case "cowbell": this.tone(B, "square", f, t, 0.14, 0.13, 0, 0, 2800, 3); this.tone(B, "square", f * 1.48, t, 0.14, 0.1, 0, 0, 2800, 3); break;
      case "marimba": this.tone(B, "sine", f, t, 0.35, 0.34, 0); this.tone(B, "sine", f * 4, t, 0.06, 0.08, 0); break;
      case "koto": this.tone(B, "triangle", f, t, Math.min(0.9, dur * 1.5), 0.3, 0, 0.995, 2400, 2); this.tone(B, "sawtooth", f * 2, t, 0.05, 0.06, 0, 0, 3000); break;
      case "keys": this.tone(B, "sine", f, t, Math.max(0.3, dur), 0.26, 0.004); this.tone(B, "triangle", f * 2, t, Math.max(0.2, dur * 0.6), 0.07, 0.004, 0, 2000); break;
      case "flute": {
        const o = c.createOscillator(), v = c.createOscillator(), vg = c.createGain(), g = c.createGain();
        o.type = "sine"; o.frequency.setValueAtTime(f, t); v.frequency.value = 5.5; vg.gain.value = f * 0.012; v.connect(vg); vg.connect(o.frequency);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.24, t + 0.05); g.gain.setValueAtTime(0.22, t + Math.max(0.06, dur * 0.8)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.1);
        o.connect(g); g.connect(B); o.start(t); v.start(t); o.stop(t + dur + 0.15); v.stop(t + dur + 0.15);
        this.noiseBreath(t, dur);
        break;
      }
      case "acid": {
        // a resonant filter that snaps open and closes on every note
        const o = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain();
        o.type = "sawtooth"; o.frequency.setValueAtTime(f / 2, t);
        lp.type = "lowpass"; lp.Q.value = 14; lp.frequency.setValueAtTime(400, t); lp.frequency.exponentialRampToValueAtTime(2600 + this.energy * 2400, t + 0.03); lp.frequency.exponentialRampToValueAtTime(380, t + Math.max(0.12, dur));
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.22, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
        o.connect(lp); lp.connect(g); g.connect(B); o.start(t); o.stop(t + dur + 0.12);
        break;
      }
    }
  }
  private bass(kind: Bass, f: number, t: number, dur: number, sx: number) {
    const c = this.ctx!, B = this.bus!.bass;
    switch (kind) {
      case "roll": this.tone(B, "sawtooth", f, t, dur, 0.5, 0, 0, 520 + this.energy * 700, 2); break;
      case "reese": for (const d of [-0.01, 0.01]) this.tone(B, "sawtooth", f * (1 + d), t, dur, 0.34, 0.01, 0, 420 + this.energy * 400, 1.5); this.tone(B, "sine", f / 2, t, dur, 0.5, 0.01); break;
      case "acid": this.tone(B, "sawtooth", f, t, dur, 0.4, 0, 0, 900, 10); break;
      case "pulse": this.tone(B, "pulse", f, t, dur, 0.42, 0, 0, 900); break;
      case "tri": this.tone(B, "triangle", f, t, dur, 0.8, 0); break;
      case "drive": { const o = c.createOscillator(), g = c.createGain(); o.type = "sawtooth"; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.32, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.04); o.connect(g); g.connect(this.drive!); o.start(t); o.stop(t + dur + 0.08); break; }
      case "slap": this.tone(B, "square", f, t, dur * 0.8, 0.4, 0, 0, sx % 8 === 6 ? 1600 : 900); this.tone(B, "sine", f, t, dur, 0.5, 0); break;
      case "sub": this.tone(B, "sine", f, t, dur, 0.9, 0.005); break;
    }
  }
  private noiseBreath(t: number, dur: number) {
    const c = this.ctx!, n = c.createBufferSource(); n.buffer = this.noise;
    const fl = c.createBiquadFilter(); fl.type = "bandpass"; fl.frequency.value = 2400; fl.Q.value = 1.5;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.025, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.1, dur));
    n.connect(fl); fl.connect(g); g.connect(this.bus!.lead); n.start(t, Math.random() * 0.5); n.stop(t + dur + 0.05);
  }
  private padNote(f: number, t: number, dur: number, dark: boolean) {
    for (const d of [-0.007, 0.007]) this.tone(this.bus!.chord, "sawtooth", f * (1 + d), t, dur, 0.16, 0.4, 0, dark ? 700 : 1300);
  }
  private duckPump(t: number, st: number) {
    const g = this.pump!.gain;
    g.setValueAtTime(0.35, t); g.linearRampToValueAtTime(1, t + st * 2.6);
  }
  private riser(t: number, dur: number) {
    const c = this.ctx!, n = c.createBufferSource(); n.buffer = this.noise; n.loop = true;
    const fl = c.createBiquadFilter(); fl.type = "bandpass"; fl.Q.value = 2; fl.frequency.setValueAtTime(400, t); fl.frequency.exponentialRampToValueAtTime(9000, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + dur * 0.95); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);
    n.connect(fl); fl.connect(g); g.connect(this.bus!.drums); n.start(t); n.stop(t + dur + 0.1);
  }
  private kick(t: number, v: number) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    o.connect(g); g.connect(this.bus!.drums); o.start(t); o.stop(t + 0.27);
  }
  private tom(t: number, v: number) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(52, t + 0.3);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    o.connect(g); g.connect(this.bus!.drums); o.start(t); o.stop(t + 0.5);
    this.noiseHit(t, v * 0.35, "lowpass", 500, 0.12);
  }
  private snare(t: number, v: number) {
    this.noiseHit(t, v, "bandpass", 2200, 0.15);
    this.tone(this.bus!.drums, "triangle", 190, t, 0.07, v * 0.6, 0, 0.5);
  }
  private noiseHit(t: number, v: number, type: BiquadFilterType, f: number, dur: number) {
    const c = this.ctx!, n = c.createBufferSource(); n.buffer = this.noise;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = 0.8;
    const g = c.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(fl); fl.connect(g); g.connect(this.bus!.drums); n.start(t, Math.random() * 0.5); n.stop(t + dur + 0.02);
  }
}

function degree(scale: number[], d: number) {
  const n = scale.length;
  const o = Math.floor(d / n), i = ((d % n) + n) % n;
  return o * 12 + scale[i];
}

function compose(spec: SongSpec): Song {
  const r = new Rng(spec.seed * 2654435761);
  const st = { ...S[spec.band] };
  const mode = spec.mood === "boss" && (spec.mode === "maj" || spec.mode === "lyd" || spec.mode === "mix") ? "phr" : spec.mode;
  const scale = SCALE[mode];
  const minorish = mode === "min" || mode === "dor" || mode === "phr";
  const progs = PROGS[minorish ? "minor" : "major"];
  const bpm = spec.bpm * (spec.mood === "title" ? 0.9 : 1) * (0.97 + r.next() * 0.06);
  // every stage changes a few things about its band so races in the same world sound different
  if (spec.mood === "play" && st.lead !== "brass" && st.lead !== "koto" && st.lead !== "flute" && r.chance(0.35)) st.lead = r.pick<Lead>(["pluck", "bell", "marimba", "keys", "pulse", "super"]);
  if (spec.mood === "play" && st.arp !== "none" && r.chance(0.4)) st.arp = r.pick<Arp>(["up", "updown", "gate"]);
  const up = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => k % (r.chance(0.5) ? 4 : 6));
  const arpOrder = st.arp === "updown" ? [0, 1, 2, 3, 4, 3, 2, 1] : st.arp === "gate" ? r.shuffle([0, 1, 2, 3, 0, 2, 1, 3]) : up;
  return { spec, st, scale, root: spec.root, spb: 60 / bpm, prog: r.pick(progs), progB: r.pick(progs), motifA: motif(r, 0), motifB: motif(r, 2), arpOrder, bars: 16 };
}

/** a 2-bar riff: rhythm cells, chord-tone landings, a small range and a resolution */
function motif(r: Rng, shift: number): (number | null)[] {
  const cells = [[1, 0, 0, 0], [1, 0, 1, 0], [1, 1, 1, 0], [1, 0, 0, 1], [0, 0, 1, 0], [1, 1, 0, 1], [0, 1, 1, 0], [1, 0, 1, 1]];
  const out: (number | null)[] = [];
  let d = r.pick([0, 2, 4]) + shift;
  for (let beat = 0; beat < 8; beat++) {
    const cell = beat === 7 ? [1, 0, 0, 0] : r.pick(cells);
    for (let k = 0; k < 4; k++) {
      if (!cell[k]) { out.push(null); continue; }
      if (k === 0 && beat % 2 === 0) d = r.pick([0, 2, 4, 7]) + shift;
      else d += r.pick([-2, -1, -1, 1, 1, 2, 3]);
      d = Math.max(-3, Math.min(9, d));
      out.push(beat === 7 ? 0 : d);
    }
  }
  return out;
}
