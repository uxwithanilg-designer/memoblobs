// Rustbowl Derby — the soundtrack, played live with Web Audio (no music files): a rock band per arena. Dirty garage
// rock in the Dust Bowl, stoner fuzz in the Mudslide Pit, punk at the Scrapyard, surf twang at the beach, rockabilly
// slap bass at the Farmyard, funk at the Harbor, boom-bap in the neon arena, chicken-pickin' country at the Speedway,
// swampy blues in the Bayou, metal gallops at the Volcano Forge, industrial clank on the Factory Floor... and the
// Juggernauts get heavy metal with brass and war drums. Every stage seeds a new song in its arena's style — its own
// riff, chords, bass line, lead and tempo — so the music doesn't repeat from match to match. The song breathes with
// the fight: drums and the riff to start, the full band once it gets going, and when it's down to the last rival (or
// the clock is running out) the lead guitar screams over the top. Guitars go through a distortion and a speaker
// cabinet filter; the lead bounces left and right through a stereo echo.
import { audio } from "@/lib/audio";
import { isPhone } from "@/lib/perf";
import { Rng } from "./core";
import type { Band, Mode } from "./worlds";

const SCALE: Record<Mode, number[]> = {
  maj: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 10], dor: [0, 2, 3, 5, 7, 9, 10], mix: [0, 2, 4, 5, 7, 9, 10],
  lyd: [0, 2, 4, 6, 7, 9, 11], phr: [0, 1, 3, 5, 7, 8, 10], hmin: [0, 2, 3, 5, 7, 8, 11],
};
const BLUES = [0, 3, 5, 6, 7, 10];
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

type Gtr = "fuzz" | "crunch" | "clean" | "twang" | "synth" | "none";
type Lead = "fuzz" | "twang" | "tremolo" | "organ" | "synth" | "brass" | "harp" | "clav";
type Bass = "pick" | "slap" | "walk" | "sub" | "drive" | "synth";
// drums — k kick, s snare, h hat, o open hat, c crash, r ride, t tom, b rim, m metal hit, l clap
// guitar — X power chord, x palm-muted chug, - let it ring, . rest
interface Style { gtr: Gtr; gtrPat: string; lead: Lead; bass: Bass; bassPat: string; drums: string[]; swing: number; oct: number; pad: boolean; blues?: boolean }
const S: Record<Band, Style> = {
  garage: { gtr: "crunch", gtrPat: "X.X.X.XxX.X.X.Xx", lead: "fuzz", bass: "pick", bassPat: "x.x.x.x.x.x.x.x.", drums: ["k.....k.k.......", "....s.......s...", "h.h.h.h.h.h.h.h."], swing: 0, oct: 72, pad: false },
  punk: { gtr: "fuzz", gtrPat: "XXXXXXXXXXXXXXXX", lead: "fuzz", bass: "pick", bassPat: "xxxxxxxxxxxxxxxx", drums: ["k...k...k...k...", "..s...s...s...s.", "hhhhhhhhhhhhhhhh"], swing: 0, oct: 74, pad: false },
  metal: { gtr: "fuzz", gtrPat: "xxX.xxX.xxX.X-X-", lead: "fuzz", bass: "drive", bassPat: "xxx.xxx.xxx.x.x.", drums: ["kkk.kkk.kkk.k.k.", "....s.......s...", "c...h...h...h..."], swing: 0, oct: 74, pad: false },
  stoner: { gtr: "fuzz", gtrPat: "X-----X-X---X---", lead: "fuzz", bass: "drive", bassPat: "x-----x-x---x---", drums: ["k.....k...k.....", "....s.......s...", "r...r...r...r..."], swing: 0.06, oct: 70, pad: false },
  rockabilly: { gtr: "twang", gtrPat: "..X...X...X...X.", lead: "twang", bass: "walk", bassPat: "x...x...x...x...", drums: ["k.......k.......", "....s.......s...", "h.hhh.hhh.hhh.hh"], swing: 0.16, oct: 74, pad: false },
  funk: { gtr: "clean", gtrPat: "x.xxX.x.x.xxX.xx", lead: "clav", bass: "slap", bassPat: "x..x..x.x.x...x.", drums: ["k.....k...k..k..", "....s.......s...", "hhhhhhohhhhhhhoh"], swing: 0.08, oct: 72, pad: false },
  hiphop: { gtr: "none", gtrPat: "................", lead: "clav", bass: "sub", bassPat: "x.....x...x.....", drums: ["k......kk.k.....", "....l.......l...", "h.h.h.h.h.h.h.hh"], swing: 0.12, oct: 72, pad: true },
  surf: { gtr: "twang", gtrPat: "X..X..X.X..X..X.", lead: "tremolo", bass: "pick", bassPat: "x..x..x.x..x..x.", drums: ["k.......k.k.....", "....s.......s...", "h.h.h.h.h.h.h.h."], swing: 0, oct: 76, pad: false },
  country: { gtr: "twang", gtrPat: "X.x.X.x.X.x.X.x.", lead: "twang", bass: "walk", bassPat: "x...x...x...x...", drums: ["k.......k.......", "bsbsbsbsbsbsbsbs"], swing: 0.05, oct: 74, pad: false },
  electro: { gtr: "synth", gtrPat: "X.X.X.X.X.X.X.X.", lead: "synth", bass: "synth", bassPat: "xxxxxxxxxxxxxxxx", drums: ["k...k...k...k...", "....l.......l...", "..o...o...o...o."], swing: 0, oct: 74, pad: true },
  industrial: { gtr: "fuzz", gtrPat: "x.x.X...x.x.X...", lead: "synth", bass: "drive", bassPat: "x.xx.xx.x.xx.xx.", drums: ["k...k...k...k.k.", "....s.......s...", "m.....m.....m...", "hhhhhhhhhhhhhhhh"], swing: 0, oct: 70, pad: false },
  blues: { gtr: "crunch", gtrPat: "X..X..X..X..X..X", lead: "harp", bass: "walk", bassPat: "x..x..x..x..x..x", drums: ["k.....k.k.....k.", "....s.......s...", "r..r..r..r..r..r"], swing: 0.2, oct: 72, pad: true, blues: true },
  boss: { gtr: "fuzz", gtrPat: "xxxxX-xxxxX-X-X-", lead: "brass", bass: "drive", bassPat: "xxxxx.xxxxx.x.x.", drums: ["kkkkk.kkkkk.k.k.", "t...t...t...t.t.", "....s.......s...", "c.......h.h.h.h."], swing: 0, oct: 70, pad: true },
};
const PROGS: Record<"major" | "minor" | "blues", number[][]> = {
  major: [[0, 4, 5, 3], [0, 3, 4, 4], [0, 5, 3, 4], [0, 0, 3, 4], [5, 3, 0, 4], [0, 6, 3, 4]],
  minor: [[0, 5, 6, 4], [0, 6, 5, 6], [0, 3, 6, 5], [0, 0, 5, 6], [0, 2, 5, 4], [0, 6, 0, 4]],
  blues: [[0, 3, 0, 0], [3, 3, 0, 0], [4, 3, 0, 4]],
};

export interface SongSpec { seed: number; band: Band; root: number; mode: Mode; bpm: number; mood: "title" | "play" | "boss" }
interface Song { spec: SongSpec; st: Style; scale: number[]; root: number; spb: number; prog: number[]; progB: number[]; riffA: (number | null)[]; riffB: (number | null)[]; bars: number }

export class RbMusic {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private lp: BiquadFilterNode | null = null;
  private bus: { lead: AudioNode; bass: AudioNode; gtr: AudioNode; drums: AudioNode; pad: AudioNode; clean: AudioNode } | null = null;
  private echo: DelayNode[] = [];
  private noise: AudioBuffer | null = null;
  private drive: WaveShaperNode | null = null;
  private song: Song | null = null;
  private t0 = 0; private step = 0; private timer = 0;
  private vol = 1.1;
  private energy = 0.5; private energyTo = 0.5;
  private paused = false;
  private lite = isPhone();

  private ensure(): boolean {
    if (this.ctx && this.out) return true;
    const c = audio.ensure();
    const dest = audio.musicOut;
    if (!c || !dest) return false;
    this.ctx = c;
    this.out = c.createGain(); this.out.gain.value = 0.0001;
    this.lp = c.createBiquadFilter(); this.lp.type = "lowpass"; this.lp.frequency.value = 7000; this.lp.Q.value = 0.7;
    this.out.connect(this.lp); this.lp.connect(dest);
    const pan = (p: number, g: number, to: AudioNode) => { const n = c.createStereoPanner(); n.pan.value = p; const gg = c.createGain(); gg.gain.value = g; gg.connect(n); n.connect(to); return gg; };
    // the guitar rig: a distortion, then a speaker-cabinet filter (cut the fizz, a bump in the mids)
    const dist = c.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = (Math.atan(x * 9) / Math.atan(9)); }
    dist.curve = curve; dist.oversample = this.lite ? "none" : "2x";
    const cab = c.createBiquadFilter(); cab.type = "lowpass"; cab.frequency.value = 3600; cab.Q.value = 0.9;
    const mid = c.createBiquadFilter(); mid.type = "peaking"; mid.frequency.value = 900; mid.gain.value = 4; mid.Q.value = 0.8;
    const hp = c.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 90;
    const gtrIn = c.createGain(); gtrIn.gain.value = 1;
    gtrIn.connect(dist); dist.connect(hp); hp.connect(mid); mid.connect(cab);
    // double-tracked: the rhythm guitar sits a little left and a little right
    const gl = c.createStereoPanner(), gr = c.createStereoPanner(), dly = c.createDelay(0.05), gg = c.createGain();
    gl.pan.value = -0.55; gr.pan.value = 0.55; dly.delayTime.value = 0.018; gg.gain.value = 0.16;
    cab.connect(gl); cab.connect(dly); dly.connect(gr); gl.connect(gg); gr.connect(gg); gg.connect(this.out);
    this.bus = {
      lead: pan(0.15, 0.17, this.out), bass: pan(0, 0.34, this.out), gtr: gtrIn, drums: pan(0, 0.5, this.out), pad: pan(-0.1, 0.1, this.out), clean: pan(-0.25, 0.2, this.out),
    };
    // a ping-pong echo on the lead: left, then right
    const dl = c.createDelay(1), dr = c.createDelay(1), fb = c.createGain(), lpf = c.createBiquadFilter(), pl = c.createStereoPanner(), pr = c.createStereoPanner(), wet = c.createGain();
    dl.delayTime.value = 0.375; dr.delayTime.value = 0.375; fb.gain.value = 0.3; lpf.type = "lowpass"; lpf.frequency.value = 3200; wet.gain.value = 0.28;
    pl.pan.value = -0.85; pr.pan.value = 0.85;
    dl.connect(lpf); lpf.connect(pl); pl.connect(wet); lpf.connect(dr); dr.connect(pr); pr.connect(wet); dr.connect(fb); fb.connect(dl); wet.connect(this.out);
    this.bus.lead.connect(dl); this.bus.clean.connect(dl);
    this.echo = [dl, dr];
    // drive for the heavy bass
    this.drive = c.createWaveShaper();
    const bc = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const x = i / 128 - 1; bc[i] = Math.tanh(x * 3); }
    this.drive.curve = bc; this.drive.connect(this.bus.bass);
    const len = c.sampleRate;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }

  play(spec: SongSpec) {
    if (!this.ensure()) return;
    const c = this.ctx!;
    this.song = compose(spec);
    for (const d of this.echo) d.delayTime.setValueAtTime(Math.min(0.9, this.song.spb * 0.75), c.currentTime);
    if (this.timer) window.clearInterval(this.timer);
    const now = c.currentTime;
    this.out!.gain.cancelScheduledValues(now);
    this.out!.gain.setValueAtTime(Math.max(0.0001, this.out!.gain.value), now);
    this.out!.gain.linearRampToValueAtTime(0.0001, now + 0.3);
    this.out!.gain.linearRampToValueAtTime(this.paused ? 0.0001 : this.vol, now + 1.4);
    this.t0 = now + 0.35; this.step = 0;
    this.timer = window.setInterval(() => this.schedule(), this.lite ? 50 : 25);
    this.schedule();
  }
  /** how hard the band plays: 0.3 calm .. 1 everything in, the lead screaming */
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
    this.energy += (this.energyTo - this.energy) * 0.06;
    this.lp!.frequency.setTargetAtTime(1800 + Math.pow(this.energy, 1.5) * 14000, c.currentTime, 0.4);
    const ahead = this.lite ? 0.5 : 0.18;
    const st = s.spb / 4;
    while (this.t0 + this.step * st < c.currentTime + ahead) {
      const t = this.t0 + this.step * st + (this.step % 2 === 1 ? s.st.swing * st : 0);
      if (t > c.currentTime - 0.05) this.note(s, this.step, t, st);
      this.step++;
    }
  }

  private note(s: Song, n: number, t: number, st: number) {
    const sx = n % 16, barN = Math.floor(n / 16), bar = barN % s.bars;
    // sections: 0-3 intro, 4-11 groove (verse, then chorus), 12-15 break and build
    const sec = bar < 4 ? 0 : bar < 12 ? 1 : 2;
    const prog = sec === 1 && bar >= 8 ? s.progB : s.prog;
    const deg = prog[bar % prog.length];
    const chordRoot = s.root + degree(s.scale, deg);
    const Y = s.st, mood = s.spec.mood, e = this.energy;
    const title = mood === "title";
    const brk = sec === 2 && bar >= 14;
    // drums
    for (let li = 0; li < Y.drums.length; li++) {
      const ch = Y.drums[li][sx];
      if (ch === "." || ch === "-") continue;
      if (title && li > 1) continue;
      if (e < 0.4 && li > 1 && ch !== "c") continue;
      if (brk && ch === "k" && bar === 14) continue;
      switch (ch) {
        case "k": this.kick(t, mood === "boss" ? 1 : 0.9); break;
        case "s": this.snare(t, 0.55); break;
        case "l": this.noiseHit(t, 0.4, "bandpass", 1400, 0.13); this.noiseHit(t + 0.012, 0.3, "bandpass", 1700, 0.1); break;
        case "h": this.noiseHit(t, sx % 4 === 0 ? 0.13 : 0.08, "highpass", 8000, 0.035); break;
        case "o": this.noiseHit(t, 0.12, "highpass", 6500, 0.22); break;
        case "c": if (sx === 0 && bar % 4 === 0) this.crash(t, 0.22); else this.noiseHit(t, 0.08, "highpass", 8000, 0.04); break;
        case "r": this.ride(t, 0.1); break;
        case "t": this.tom(t, sx % 4 === 0 ? 0.8 : 0.55); break;
        case "b": this.tone(this.bus!.drums, "square", 1700, t, 0.012, 0.06, 0); break;
        case "m": this.noiseHit(t, 0.22, "bandpass", 3300, 0.09); this.tone(this.bus!.drums, "square", 380, t, 0.06, 0.08, 0, 0.7); break;
      }
    }
    // a crash on every new section, a snare roll into the drop
    if (sx === 0 && (bar === 4 || bar === 8 || bar === 0) && !title) this.crash(t, 0.26);
    if (brk && bar === 15 && !title && (sx % 2 === 0 || sx > 8)) this.snare(t, 0.15 + (sx / 16) * 0.45);
    if (brk && bar === 15 && sx >= 12 && !title) this.tom(t, 0.5);
    // the bass
    if (Y.bassPat[sx] === "x" && !(brk && sx % 8 !== 0) && !(title && sec === 0 && sx % 8 !== 0)) {
      let m = chordRoot - 24;
      // a walking bass climbs the chord: root, third, fifth, sixth
      if (Y.bass === "walk") m += [0, degree(s.scale, deg + 2) - degree(s.scale, deg), 7, 9][Math.floor(sx / 4)];
      if (Y.bass === "slap" && sx % 8 === 6) m += 12;
      const sustain = Y.bassPat[(sx + 1) % 16] === "-";
      this.bass(Y.bass, mtof(m), t, sustain ? st * 3.6 : st * (Y.bass === "sub" ? 3.5 : 0.85), sx);
    }
    // the rhythm guitar: power chords and palm-muted chugs
    const g = Y.gtrPat[sx];
    if (Y.gtr !== "none" && (g === "X" || g === "x") && !(brk && bar === 14) && !(title && sec === 0 && sx % 4 !== 0)) {
      let len = 1;
      while (len < 8 && Y.gtrPat[(sx + len) % 16] === "-") len++;
      this.chord(Y.gtr, chordRoot - 12, t, g === "x" ? st * 0.55 : st * len * 0.95, g === "x");
    }
    // pads: an organ or strings under the band
    if (Y.pad && sx === 0 && sec !== 0) {
      const tri = [0, 2, 4].map((k) => s.root + degree(s.scale, deg + k));
      for (const m of tri) this.pad(mtof(m), t, s.spb * 4 * 0.98, mood === "boss");
    }
    if (title && sec === 0) return;
    // the lead: silent in the intro and when calm; it screams an octave up at full energy
    if (sec === 0 || e < 0.5) return;
    const riff = sec === 2 ? s.riffB : Math.floor(bar / 2) % 4 === 3 ? s.riffB : s.riffA;
    const idx = (bar % 2) * 16 + sx;
    const stp = riff[idx % riff.length];
    if (stp === null || stp === undefined) return;
    let len = 1;
    while (idx + len < riff.length && riff[idx + len] === null && len < 6) len++;
    const sc = Y.blues ? BLUES : s.scale;
    const m = Y.oct + (s.root % 12) - 60 + degree(sc, stp) + (e > 0.92 ? 12 : 0);
    this.lead(Y.lead, mtof(m), t, st * len * 0.9, sx);
  }

  // ---------------------------------------------------------------- voices
  private tone(dest: AudioNode, type: OscillatorType, f: number, t: number, dur: number, vel: number, attack: number, drop = 0, cutoff = 0, q = 0.7) {
    const c = this.ctx!;
    const o = c.createOscillator();
    o.type = type;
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
  /** a power chord (root, fifth, octave) through the guitar rig; muted = a short dark chug */
  private chord(kind: Gtr, root: number, t: number, dur: number, muted: boolean) {
    const c = this.ctx!, B = this.bus!;
    const notes = this.lite ? [0, 7] : [0, 7, 12];
    if (kind === "twang" || kind === "clean") {
      // clean: a bright pluck, all the chord tones (twang adds a slide down into it)
      for (const k of kind === "twang" ? [0, 7, 12] : [0, 4, 7, 12]) this.tone(B.clean, kind === "twang" ? "sawtooth" : "triangle", mtof(root + 12 + k), t, muted ? 0.06 : Math.min(0.5, dur), muted ? 0.08 : 0.12, 0, 0, kind === "twang" ? 2600 : 3200, 2);
      return;
    }
    if (kind === "synth") { for (const k of notes) this.tone(B.clean, "sawtooth", mtof(root + 12 + k), t, Math.min(dur, 0.3), 0.08, 0.005, 0, 1800 + this.energy * 2500, 3); return; }
    const vel = kind === "fuzz" ? 0.32 : 0.26;
    for (const k of notes) {
      const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
      o.type = "sawtooth"; o.frequency.setValueAtTime(mtof(root + k) * (1 + (k === 7 ? 0.002 : 0)), t);
      f.type = "lowpass"; f.frequency.setValueAtTime(muted ? 700 : 2400, t); f.Q.value = muted ? 2 : 0.8;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vel, t + 0.004);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vel * (muted ? 0.05 : 0.5)), t + Math.max(0.03, dur));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);
      o.connect(f); f.connect(g); g.connect(B.gtr); o.start(t); o.stop(t + dur + 0.08);
    }
  }
  private lead(kind: Lead, f: number, t: number, dur: number, sx: number) {
    const c = this.ctx!, B = this.bus!;
    switch (kind) {
      case "fuzz": case "brass": {
        // a screaming lead: a bend up into the note, then vibrato
        const o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter(), vib = c.createOscillator(), vg = c.createGain();
        o.type = kind === "brass" ? "sawtooth" : "square";
        const bend = sx % 4 === 0 && dur > 0.2;
        o.frequency.setValueAtTime(bend ? f * 0.944 : f, t); if (bend) o.frequency.linearRampToValueAtTime(f, t + 0.08);
        vib.frequency.value = 5.5; vg.gain.value = f * 0.012; vib.connect(vg); vg.connect(o.frequency);
        lp.type = "lowpass"; lp.frequency.value = kind === "brass" ? 1600 + this.energy * 1500 : 2800; lp.Q.value = 1.5;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(kind === "brass" ? 0.2 : 0.16, t + (kind === "brass" ? 0.04 : 0.01));
        g.gain.exponentialRampToValueAtTime(0.06, t + Math.max(0.05, dur)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
        o.connect(lp); lp.connect(g); g.connect(kind === "brass" ? B.lead : B.gtr); if (kind === "fuzz") g.connect(B.lead);
        o.start(t); vib.start(t); o.stop(t + dur + 0.1); vib.stop(t + dur + 0.1);
        if (kind === "brass") this.tone(B.lead, "sawtooth", f / 2, t, dur, 0.1, 0.05, 0, 900);
        break;
      }
      case "twang": this.tone(B.lead, "sawtooth", f, t, Math.min(0.35, dur), 0.26, 0, 0, 2400, 4); this.tone(B.lead, "triangle", f * 2, t, 0.12, 0.08, 0); break;
      case "tremolo": {
        // surf: the note picked fast, over and over
        const reps = Math.max(1, Math.round(dur / (this.song!.spb / 8)));
        for (let k = 0; k < Math.min(8, reps); k++) this.tone(B.lead, "sawtooth", f, t + k * (this.song!.spb / 8), this.song!.spb / 9, 0.18, 0, 0, 2800, 3);
        break;
      }
      case "organ": for (const m of [1, 2, 3]) this.tone(B.lead, "sine", f * m, t, dur, 0.14 / m, 0.01); break;
      case "harp": {
        // harmonica: a reedy square with a slide
        const o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
        o.type = "square"; o.frequency.setValueAtTime(f * 0.97, t); o.frequency.linearRampToValueAtTime(f, t + 0.06);
        lp.type = "bandpass"; lp.frequency.value = 1500; lp.Q.value = 1.2;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.22, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
        o.connect(lp); lp.connect(g); g.connect(B.lead); o.start(t); o.stop(t + dur + 0.1);
        break;
      }
      case "synth": this.tone(B.lead, "sawtooth", f, t, dur, 0.18, 0.01, 0, 3200); this.tone(B.lead, "sawtooth", f * 1.008, t, dur, 0.12, 0.01, 0, 3200); break;
      case "clav": this.tone(B.lead, "square", f, t, Math.min(0.18, dur), 0.18, 0, 0, 2400, 5); break;
    }
  }
  private bass(kind: Bass, f: number, t: number, dur: number, sx: number) {
    const c = this.ctx!, B = this.bus!.bass;
    switch (kind) {
      case "pick": this.tone(B, "sawtooth", f, t, dur, 0.42, 0, 0, 650 + this.energy * 500, 1.5); this.tone(B, "sine", f, t, dur, 0.4, 0); break;
      case "walk": this.tone(B, "triangle", f, t, dur, 0.75, 0.005); this.tone(B, "sawtooth", f, t, 0.08, 0.15, 0, 0, 900); break;
      case "slap": this.tone(B, "square", f, t, dur * 0.8, 0.36, 0, 0, sx % 8 === 6 ? 1700 : 900); this.tone(B, "sine", f, t, dur, 0.5, 0); break;
      case "sub": this.tone(B, "sine", f, t, dur, 0.9, 0.005, 0.85); break;
      case "synth": this.tone(B, "sawtooth", f, t, dur, 0.45, 0, 0, 500 + this.energy * 900, 4); break;
      case "drive": { const o = c.createOscillator(), g = c.createGain(); o.type = "sawtooth"; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.04); o.connect(g); g.connect(this.drive!); o.start(t); o.stop(t + dur + 0.08); break; }
    }
  }
  private pad(f: number, t: number, dur: number, dark: boolean) {
    if (this.lite) { this.tone(this.bus!.pad, "triangle", f, t, dur, 0.18, 0.3); return; }
    for (const d of [-0.006, 0.006]) this.tone(this.bus!.pad, dark ? "sawtooth" : "triangle", f * (1 + d), t, dur, 0.15, 0.3, 0, dark ? 800 : 2200);
  }
  private kick(t: number, v: number) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.1);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g); g.connect(this.bus!.drums); o.start(t); o.stop(t + 0.24);
    this.noiseHit(t, v * 0.15, "lowpass", 2500, 0.012);
  }
  private tom(t: number, v: number) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.28);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    o.connect(g); g.connect(this.bus!.drums); o.start(t); o.stop(t + 0.45);
    this.noiseHit(t, v * 0.3, "lowpass", 600, 0.1);
  }
  private snare(t: number, v: number) {
    this.noiseHit(t, v, "bandpass", 2000, 0.16);
    this.noiseHit(t, v * 0.4, "highpass", 5000, 0.08);
    this.tone(this.bus!.drums, "triangle", 200, t, 0.06, v * 0.6, 0, 0.5);
  }
  private crash(t: number, v: number) { this.noiseHit(t, v, "highpass", 5200, 1.3); this.noiseHit(t, v * 0.5, "bandpass", 3000, 0.6); }
  private ride(t: number, v: number) { this.noiseHit(t, v, "highpass", 7000, 0.3); this.tone(this.bus!.drums, "sine", 3400, t, 0.12, v * 0.25, 0); }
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
  const minorish = mode === "min" || mode === "dor" || mode === "phr" || mode === "hmin";
  const progs = st.blues ? PROGS.blues : PROGS[minorish ? "minor" : "major"];
  const bpm = spec.bpm * (spec.mood === "title" ? 0.92 : 1) * (0.97 + r.next() * 0.06);
  // every stage changes a few things about its band so matches in the same arena sound different
  if (spec.mood === "play" && r.chance(0.35)) st.gtrPat = mutate(r, st.gtrPat);
  if (spec.mood === "play" && r.chance(0.3)) st.bassPat = mutate(r, st.bassPat);
  return { spec, st, scale, root: spec.root, spb: 60 / bpm, prog: r.pick(progs), progB: r.pick(progs), riffA: riff(r, 0), riffB: riff(r, 2), bars: 16 };
}
/** move a few hits of a 16-step pattern around (keeps the downbeat) */
function mutate(r: Rng, p: string): string {
  const a = p.split("");
  for (let k = 0; k < 3; k++) {
    const i = 1 + r.int(0, 14);
    if (a[i] === "-") continue;
    const j = Math.min(15, Math.max(1, i + r.pick([-1, 1])));
    if (a[j] === "-") continue;
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a.join("");
}
/** a 2-bar lead riff: rhythm cells, chord-tone landings, a small range and a resolution */
function riff(r: Rng, shift: number): (number | null)[] {
  const cells = [[1, 0, 0, 0], [1, 0, 1, 0], [1, 1, 1, 0], [1, 0, 0, 1], [0, 0, 1, 0], [1, 1, 0, 1], [0, 1, 1, 0], [1, 0, 1, 1]];
  const out: (number | null)[] = [];
  let d = r.pick([0, 2, 4]) + shift;
  for (let beat = 0; beat < 8; beat++) {
    const cell = beat === 7 ? [1, 0, 0, 0] : r.pick(cells);
    for (let k = 0; k < 4; k++) {
      if (!cell[k]) { out.push(null); continue; }
      if (k === 0 && beat % 2 === 0) d = r.pick([0, 2, 4, 5]) + shift;
      else d += r.pick([-2, -1, -1, 1, 1, 2]);
      d = Math.max(-2, Math.min(9, d));
      out.push(beat === 7 ? 0 : d);
    }
  }
  return out;
}
