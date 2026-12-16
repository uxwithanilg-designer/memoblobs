// Flarepoint Heroes — the soundtrack, composed live with Web Audio (no music files). Every arena has its own style —
// desert strings and hand drums on the mesa and in the bazaar, taiko drums at the temple and on the lantern roofs,
// driving action synths at the snow base and the Solar Crown, surf guitar on the harbor, rock in the railyard and the
// foundry, steel drums at the resort, synthwave in the Neon District and at the skyport, funk in the fields and the
// village, drum & bass in the caverns, a big orchestra at the docks and the citadel, electro on the moon, dreamy bells
// in the gardens and a brass march in the clockwork plaza — and every stage seeds a new song in it (its own chords,
// bass line, arpeggio, melody and tempo), so a match never sounds like the one before. The song breathes with the
// match: a light intro, the full groove once the fight's on, the high lead and arps when the score's close, in
// overtime and against the Warden. Kicks pump the pads; the lead and arps echo left and right.
import { audio } from "@/lib/audio";
import { isPhone } from "@/lib/perf";
import { Rng } from "./core";
import type { Band, Mode } from "./arenas";

const SCALE: Record<Mode, number[]> = {
  maj: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 10], dor: [0, 2, 3, 5, 7, 9, 10], mix: [0, 2, 4, 5, 7, 9, 10],
  lyd: [0, 2, 4, 6, 7, 9, 11], phr: [0, 1, 3, 5, 7, 8, 10], hmin: [0, 2, 3, 5, 7, 8, 11],
};
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

type Lead = "pluck" | "bell" | "square" | "pulse" | "flute" | "brass" | "marimba" | "steel" | "saw" | "organ";
type Bass = "tri" | "pulse" | "slap" | "sub" | "roll" | "pick" | "tuba";
type Arp = "up" | "updown" | "gate" | "none";
// drums — k kick, s snare, c clap, h hat, o open hat, r rim, b bongo, t tambourine/shaker, n noise (chip)
interface Style { lead: Lead; lead2: Lead; bass: Bass; arp: Arp; pad: "strings" | "organ" | "soft" | "none"; drums: string[]; bassPat: string; swing: number; oct: number; stab?: boolean }
const S: Record<Band, Style> = {
  desert: { lead: "pluck", lead2: "flute", bass: "pick", arp: "updown", pad: "strings", drums: ["k.....k...k.....", "....r.......r..r", "t.t.t.t.t.t.t.t.", "b..b..b...b.b..."], bassPat: "x..x..x.x...x...", swing: 0.06, oct: 74 },
  taiko: { lead: "flute", lead2: "bell", bass: "sub", arp: "none", pad: "strings", drums: ["k..k..k.k...k.k.", "....b.......b.bb", "..t...t...t...t."], bassPat: "x.....x.x.......", swing: 0, oct: 74, stab: true },
  action: { lead: "saw", lead2: "brass", bass: "roll", arp: "gate", pad: "strings", drums: ["k...k...k...k...", "....s.......s...", "hhhhhhhhhhhhhhhh", "..............o."], bassPat: "xxxxxxxxxxxxxxxx", swing: 0, oct: 72, stab: true },
  surf: { lead: "pluck", lead2: "organ", bass: "pick", arp: "none", pad: "organ", drums: ["k.k...k.k.k...k.", "....s.......s...", "h.h.h.h.h.h.h.h.", "t.tt.tt.t.tt.tt."], bassPat: "x.x.x.x.x.x.x.x.", swing: 0, oct: 74 },
  synthwave: { lead: "saw", lead2: "pulse", bass: "roll", arp: "up", pad: "strings", drums: ["k...k...k...k...", "....s.......s...", "h.h.h.h.h.h.h.h."], bassPat: "x.x.x.x.x.x.x.x.", swing: 0, oct: 74 },
  dnb: { lead: "bell", lead2: "saw", bass: "sub", arp: "gate", pad: "soft", drums: ["k.........k.....", "....s.......s..s", "h.hhh.hhh.hhh.hh", ".......k........"], bassPat: "x.....x...x.....", swing: 0, oct: 76 },
  electro: { lead: "square", lead2: "saw", bass: "pulse", arp: "gate", pad: "soft", drums: ["k...k...k...k...", "....c.......c...", "..o...o...o...o.", "hhhhhhhhhhhhhhhh"], bassPat: "x.xx.x.xx.x.x.xx", swing: 0, oct: 74, stab: true },
  tropical: { lead: "steel", lead2: "marimba", bass: "sub", arp: "gate", pad: "soft", drums: ["k...k...k...k...", "...r..r...r..r..", "t.tt.tt.t.tt.tt.", "......b.b.....b."], bassPat: "x..x..x.x..x..x.", swing: 0.04, oct: 74 },
  funk: { lead: "pluck", lead2: "organ", bass: "slap", arp: "none", pad: "organ", drums: ["k..k...k.k..k...", "....s.......s...", "hhhhhhhhhhhhhhhh", "......r.....r..."], bassPat: "x..x..x.x.x..x..", swing: 0.07, oct: 72, stab: true },
  march: { lead: "brass", lead2: "flute", bass: "tuba", arp: "none", pad: "strings", drums: ["k...k...k...k...", "s..ss...s..ss.s.", "....c.......c..."], bassPat: "x...x...x...x...", swing: 0, oct: 72, stab: true },
  rock: { lead: "saw", lead2: "brass", bass: "roll", arp: "none", pad: "organ", drums: ["k.k...k.k.k...k.", "....s.......s...", "hhhhhhhhhhhhhhhh"], bassPat: "xxxxxxxxxxxxxxxx", swing: 0, oct: 72 },
  dreamy: { lead: "bell", lead2: "flute", bass: "sub", arp: "updown", pad: "soft", drums: ["k.......k.......", "................", "..h...h...h...h."], bassPat: "x.......x.......", swing: 0, oct: 76 },
  orchestral: { lead: "brass", lead2: "flute", bass: "tuba", arp: "updown", pad: "strings", drums: ["k.......k.......", "....s.......s...", "........t.t.t.t."], bassPat: "x.......x...x...", swing: 0, oct: 74, stab: true },
  boss: { lead: "brass", lead2: "saw", bass: "roll", arp: "updown", pad: "strings", drums: ["k.kk..k.k.kk..k.", "....s.......s...", "hhhhhhhhhhhhhhhh"], bassPat: "xxxxxxxxxxxxxxxx", swing: 0, oct: 72 },
};
const PROGS: Record<"major" | "minor", number[][]> = {
  major: [[0, 4, 5, 3], [0, 5, 3, 4], [5, 3, 0, 4], [0, 3, 5, 4], [3, 4, 5, 5], [0, 3, 4, 4], [0, 5, 1, 4]],
  minor: [[0, 5, 2, 6], [0, 6, 5, 6], [0, 3, 6, 5], [0, 5, 6, 4], [5, 6, 0, 0], [0, 2, 5, 6]],
};

export interface SongSpec { seed: number; band: Band; root: number; mode: Mode; bpm: number; mood: "title" | "play" | "boss" }
interface Song { spec: SongSpec; st: Style; scale: number[]; root: number; spb: number; prog: number[]; progB: number[]; motifA: (number | null)[]; motifB: (number | null)[]; arpOrder: number[]; bars: number }

export class FpMusic {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private lp: BiquadFilterNode | null = null;
  private pump: GainNode | null = null;
  private bus: { lead: AudioNode; bass: AudioNode; chord: AudioNode; drums: AudioNode; arp: AudioNode } | null = null;
  private echo: DelayNode[] = [];
  private noise: AudioBuffer | null = null;
  private pulse: PeriodicWave | null = null;
  private song: Song | null = null;
  private t0 = 0; private step = 0; private timer = 0;
  private vol = 1.05;
  private energy = 0.5; private energyTo = 0.5;
  private paused = false;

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
    this.pump = c.createGain(); this.pump.gain.value = 1; this.pump.connect(this.out);
    this.bus = { lead: pan(0.12, 0.2, this.out), bass: pan(0, 0.34, this.out), chord: pan(-0.18, 0.12, this.pump), drums: pan(0, 0.48, this.out), arp: pan(0.28, 0.12, this.pump) };
    const dl = c.createDelay(1), dr = c.createDelay(1), fb = c.createGain(), lpf = c.createBiquadFilter(), pl = c.createStereoPanner(), pr = c.createStereoPanner(), wet = c.createGain();
    dl.delayTime.value = 0.375; dr.delayTime.value = 0.375; fb.gain.value = 0.3; lpf.type = "lowpass"; lpf.frequency.value = 3800; wet.gain.value = 0.28;
    pl.pan.value = -0.8; pr.pan.value = 0.8;
    dl.connect(lpf); lpf.connect(pl); pl.connect(wet); lpf.connect(dr); dr.connect(pr); pr.connect(wet); dr.connect(fb); fb.connect(dl); wet.connect(this.out);
    this.bus.lead.connect(dl); this.bus.arp.connect(dl);
    this.echo = [dl, dr];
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
  intensity(k: number) { this.energyTo = Math.max(0, Math.min(1, k)); }
  duck(sec: number) {
    if (!this.ctx || !this.out || this.paused) return;
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(Math.max(0.0001, this.out.gain.value), now);
    this.out.gain.linearRampToValueAtTime(0.18, now + 0.1);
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
    this.lp!.frequency.setTargetAtTime(2200 + Math.pow(this.energy, 1.5) * 12000, c.currentTime, 0.4);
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
    const sec = bar < 4 ? 0 : bar < 12 ? 1 : 2;
    const prog = sec === 2 ? s.progB : s.prog;
    const deg = prog[bar % prog.length];
    const B = this.bus!, mood = s.spec.mood, Y = s.st, e = this.energy;
    const title = mood === "title";
    const brk = sec === 2 && bar >= 14;
    for (let li = 0; li < Y.drums.length; li++) {
      const ch = Y.drums[li][sx];
      if (ch === ".") continue;
      if (title && li > 1) continue;
      if (e < 0.4 && li > 1) continue;
      if (e < 0.7 && li > 2 && sx % 4 !== 2) continue;
      if (brk && ch === "k") continue;
      if (ch === "k") { this.kick(t, mood === "boss" ? 1 : 0.85); if (Y.pad !== "none" || Y.arp !== "none") this.duckPump(t, st); }
      else if (ch === "s") this.snare(t, 0.45);
      else if (ch === "c") this.noiseHit(t, 0.38, "bandpass", 1500, 0.12);
      else if (ch === "h") this.noiseHit(t, sx % 4 === 2 ? 0.14 : 0.09, "highpass", 8000, 0.03);
      else if (ch === "o") this.noiseHit(t, 0.12, "highpass", 6800, 0.16);
      else if (ch === "r") this.tone(B.drums, "square", 1700, t, 0.015, sx % 4 === 0 ? 0.09 : 0.05, 0);
      else if (ch === "t") this.noiseHit(t, sx % 4 === 0 ? 0.13 : 0.08, "highpass", 9500, 0.05);
      else if (ch === "b") { this.tone(B.drums, "sine", sx % 8 === 6 ? 240 : 320, t, 0.12, 0.3, 0, 0.6); }
      else if (ch === "n") this.noiseHit(t, 0.32, "lowpass", 4000, 0.07);
    }
    if (brk && bar === 15 && !title && (sx % 2 === 0 || sx > 8)) this.snare(t, 0.12 + (sx / 16) * 0.35);
    if (brk && bar === 15 && sx === 0 && !title) this.riser(t, s.spb * 4);
    if (Y.bassPat[sx] === "x" && !(brk && sx % 4 !== 0)) {
      const chordRoot = s.root + degree(s.scale, deg);
      const walk = (Y.bass === "pick" || Y.bass === "tuba") && sx % 8 === 4 ? degree(s.scale, deg + 4) - degree(s.scale, deg) : 0;
      const oct = Y.bass === "roll" && sx % 4 !== 0 ? 12 : 0;
      this.bass(Y.bass, mtof(chordRoot - 24 + oct + walk), t, Y.bass === "sub" ? st * 3.5 : st * 0.9, sx);
    }
    const tri = [0, 2, 4].map((k) => s.root + degree(s.scale, deg + k));
    if (Y.pad !== "none" && sx === 0) for (const m of tri) this.padNote(Y.pad, mtof(m), t, s.spb * 4 * 0.98);
    if (Y.stab && !title && e > 0.45 && (sx === 6 || sx === 14)) for (const m of tri) this.tone(B.chord, Y.lead === "brass" ? "sawtooth" : "square", mtof(m + 12), t, st * 0.8, 0.12, 0, 0, 2400);
    if (title && sec === 0) return;
    if (Y.arp !== "none" && e > 0.62 && !brk) {
      const tones = [0, 2, 4, 7].map((k) => degree(s.scale, deg + k));
      const i = s.arpOrder[sx % s.arpOrder.length];
      const gate = Y.arp === "gate" ? sx % 2 === 0 : true;
      if (gate) this.tone(B.arp, Y.lead === "square" ? "square" : "triangle", mtof(s.root + 12 + tones[i % 4] + (i >= 4 ? 12 : 0)), t, st * 0.7, 0.26 * Math.min(1, (e - 0.55) * 3), 0, 0, 3000 + e * 3000);
    }
    if (sec === 0 || e < 0.5) return;
    const motif = sec === 2 ? s.motifB : Math.floor(bar / 2) % 4 === 3 ? s.motifB : s.motifA;
    const idx = (bar % 2) * 16 + sx;
    const stp = motif[idx % motif.length];
    if (stp === null || stp === undefined) return;
    let len = 1;
    while (idx + len < motif.length && motif[idx + len] === null && len < 6) len++;
    const m = Y.oct + (s.root % 12) - 60 + degree(s.scale, stp) + (e > 0.92 ? 12 : 0);
    this.lead(sec === 2 ? Y.lead2 : Y.lead, mtof(m), t, st * len * 0.9);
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
      case "pluck": this.tone(B, "sawtooth", f, t, Math.min(0.26, dur), 0.3, 0, 0, 2200, 3); this.tone(B, "triangle", f * 2, t, 0.12, 0.08, 0); break;
      case "bell": this.tone(B, "sine", f, t, Math.max(0.5, dur * 1.6), 0.32, 0); this.tone(B, "sine", f * 3.01, t, 0.28, 0.08, 0); break;
      case "square": this.tone(B, "square", f, t, dur, 0.16, 0, 0, 5200); break;
      case "pulse": this.tone(B, "pulse", f, t, dur, 0.28, 0.01, 0, 3600); break;
      case "saw": this.tone(B, "sawtooth", f, t, dur, 0.22, 0.01, 0, 2800); this.tone(B, "sawtooth", f * 1.006, t, dur, 0.16, 0.01, 0, 2800); break;
      case "marimba": this.tone(B, "sine", f, t, 0.3, 0.4, 0); this.tone(B, "sine", f * 4, t, 0.05, 0.1, 0); break;
      case "steel": this.tone(B, "sine", f, t, Math.max(0.35, dur), 0.32, 0); this.tone(B, "sine", f * 2.0, t, 0.25, 0.14, 0); this.tone(B, "sine", f * 3.5, t, 0.08, 0.06, 0); break;
      case "organ": for (const [r, a] of [[1, 0.16], [2, 0.1], [3, 0.06], [4, 0.04]] as const) this.tone(B, "sine", f * r, t, dur, a, 0.01); break;
      case "flute": case "brass": {
        // a breathy or brassy voice with a little vibrato that comes in late
        const o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter(), lfo = c.createOscillator(), lg = c.createGain();
        o.type = kind === "flute" ? "triangle" : "sawtooth"; o.frequency.setValueAtTime(f, t);
        lfo.frequency.value = 5.2; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.012, t + Math.max(0.1, dur * 0.6));
        lfo.connect(lg); lg.connect(o.frequency);
        lp.type = "lowpass"; lp.frequency.setValueAtTime(kind === "flute" ? 3200 : 900, t); if (kind === "brass") lp.frequency.linearRampToValueAtTime(2600, t + 0.06);
        const v = kind === "flute" ? 0.32 : 0.24;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.04); g.gain.setValueAtTime(v * 0.85, t + Math.max(0.05, dur)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.12);
        o.connect(lp); lp.connect(g); g.connect(B);
        o.start(t); lfo.start(t); o.stop(t + dur + 0.15); lfo.stop(t + dur + 0.15);
        break;
      }
    }
  }
  private bass(kind: Bass, f: number, t: number, dur: number, sx: number) {
    const B = this.bus!.bass;
    switch (kind) {
      case "tri": this.tone(B, "triangle", f, t, dur, 0.8, 0); break;
      case "pulse": this.tone(B, "pulse", f, t, dur, 0.42, 0, 0, 900); break;
      case "slap": this.tone(B, "square", f, t, dur * 0.8, 0.38, 0, 0, sx % 8 === 6 ? 1600 : 900); this.tone(B, "sine", f, t, dur, 0.5, 0); break;
      case "sub": this.tone(B, "sine", f, t, dur, 0.85, 0.005); break;
      case "roll": this.tone(B, "sawtooth", f, t, dur, 0.46, 0, 0, 560 + this.energy * 700, 2); break;
      case "pick": this.tone(B, "triangle", f, t, Math.min(0.3, dur * 1.4), 0.7, 0); this.tone(B, "sawtooth", f, t, 0.08, 0.12, 0, 0, 1200); break;
      case "tuba": this.tone(B, "sawtooth", f, t, dur * 1.3, 0.38, 0.02, 0, 500, 1.2); this.tone(B, "sine", f, t, dur * 1.3, 0.4, 0.02); break;
    }
  }
  private padNote(kind: Style["pad"], f: number, t: number, dur: number) {
    const C = this.bus!.chord;
    if (kind === "strings") for (const d of [-0.006, 0.006]) this.tone(C, "sawtooth", f * (1 + d), t, dur, 0.13, 0.5, 0, 1500);
    else if (kind === "organ") { this.tone(C, "sine", f, t, dur, 0.16, 0.05); this.tone(C, "sine", f * 2, t, dur, 0.08, 0.05); }
    else this.tone(C, "triangle", f, t, dur, 0.2, 0.4, 0, 1800);
  }
  private duckPump(t: number, st: number) {
    const g = this.pump!.gain;
    g.setValueAtTime(0.45, t); g.linearRampToValueAtTime(1, t + st * 2.6);
  }
  private riser(t: number, dur: number) {
    const c = this.ctx!, n = c.createBufferSource(); n.buffer = this.noise; n.loop = true;
    const fl = c.createBiquadFilter(); fl.type = "bandpass"; fl.Q.value = 2; fl.frequency.setValueAtTime(400, t); fl.frequency.exponentialRampToValueAtTime(9000, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2, t + dur * 0.95); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);
    n.connect(fl); fl.connect(g); g.connect(this.bus!.drums); n.start(t); n.stop(t + dur + 0.1);
  }
  private kick(t: number, v: number) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.11);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g); g.connect(this.bus!.drums); o.start(t); o.stop(t + 0.24);
  }
  private snare(t: number, v: number) {
    this.noiseHit(t, v, "bandpass", 2300, 0.14);
    this.tone(this.bus!.drums, "triangle", 200, t, 0.06, v * 0.6, 0, 0.5);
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
  const mode = spec.mood === "boss" && (spec.mode === "maj" || spec.mode === "lyd" || spec.mode === "mix") ? "hmin" : spec.mode;
  const scale = SCALE[mode];
  const minorish = mode === "min" || mode === "dor" || mode === "phr" || mode === "hmin";
  const progs = PROGS[minorish ? "minor" : "major"];
  const bpm = spec.bpm * (spec.mood === "title" ? 0.92 : 1) * (0.96 + r.next() * 0.08);
  // every stage changes a few things about its band so stages in the same world sound different
  if (spec.mood === "play" && r.chance(0.35)) st.lead = r.pick<Lead>(["pluck", "bell", "marimba", "flute", "pulse", "steel"]);
  if (spec.mood === "play" && r.chance(0.3)) st.lead2 = r.pick<Lead>(["bell", "flute", "pluck", "organ", "brass"]);
  if (spec.mood === "play" && st.arp !== "none" && r.chance(0.4)) st.arp = r.pick<Arp>(["up", "updown", "gate"]);
  const up = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => k % (r.chance(0.5) ? 4 : 6));
  const arpOrder = st.arp === "updown" ? [0, 1, 2, 3, 4, 3, 2, 1] : st.arp === "gate" ? r.shuffle([0, 1, 2, 3, 0, 2, 1, 3]) : up;
  return { spec, st, scale, root: spec.root + r.int(-2, 2), spb: 60 / bpm, prog: r.pick(progs), progB: r.pick(progs), motifA: motif(r, 0), motifB: motif(r, 2), arpOrder, bars: 16 };
}

/** a 2-bar tune: rhythm cells, chord-tone landings, a small range and a resolution */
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
