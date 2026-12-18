// Brinefire Corsairs' score: sea music played live through the site's sound engine (no music files). Every sea has its
// own band: a jaunty shanty with squeezebox and fiddle on the Sunlit Shoals, steel-drum calypso in the Coral Keys, a
// misty minor waltz in the Fogbound Strait, icy bells and slow drums in the Frostwater Floes, pounding war drums at the
// Ember Isles, an eerie music box in the Ghostlight Waters, jungle marimba in the Mangrove Delta, a storm-tossed reel in
// Thunderhead Reach, a golden sunset ballad in the Gilded Lagoon, monsoon tablas in Monsoon Bay, deep glassy pads in the
// Abyssal Trench and a full war band for the Iron Armada. Every voyage seeds its own key, chords and tune; the song runs
// in sections and mutates every lap. Sea battles and bosses make it play harder and faster; menus play softly.
import { audio } from "@/lib/audio";
import { isPhone } from "@/lib/perf";
export type Band = "shanty" | "calypso" | "fog" | "frost" | "ember" | "ghost" | "mangrove" | "thunder" | "gilded" | "monsoon" | "abyss" | "armada";

export interface Score { band: Band; bpm: number; root: number; seed: number; heat: 0 | 1 | 2 }
type Lead = "saw" | "pluck" | "square" | "bell" | "koto" | "guitar" | "pulse" | "brass" | "glass" | "box";
type Bass = "acid" | "reese" | "sub" | "eight" | "pick" | "slap" | "chip" | "rolling";
type Perc = "clap" | "shaker" | "taiko" | "rim" | "tamb" | "noise" | "cowbell";
interface Style {
  scale: number[]; lead: Lead; lead2: Lead; bass: Bass; bassPat: string; pad: "warm" | "air" | "dark" | "none";
  kick: string; snare: string; hat: string; perc?: string; percKind?: Perc; swing: number; arp?: Lead; chop?: boolean; progs: number[][]; rhythm: string[]; sidechain: number;
}
const MAJ = [0, 2, 4, 5, 7, 9, 11], DOR = [0, 2, 3, 5, 7, 9, 10], MIN = [0, 2, 3, 5, 7, 8, 10], HMIN = [0, 2, 3, 5, 7, 8, 11], MPENT = [0, 3, 5, 7, 10, 12, 15], MIX = [0, 2, 4, 5, 7, 9, 10], LYD = [0, 2, 4, 6, 7, 9, 11];
const SHANTY = [[0, 3, 4, 0], [0, 4, 0, 4], [5, 3, 4, 0], [0, 3, 0, 4]], ISLE = [[0, 3, 4, 3], [0, 4, 5, 3], [3, 4, 0, 0]], MIST = [[0, 5, 3, 4], [0, 3, 6, 4], [0, 1, 0, 4]], DARK = [[0, 5, 6, 4], [0, 6, 5, 6], [0, 3, 5, 4]], DREAM = [[0, 1, 4, 5], [0, 5, 1, 4], [3, 4, 0, 1]], EPIC = [[0, 5, 3, 4], [0, 6, 5, 4], [0, 3, 6, 4], [5, 3, 0, 4]], HERO = [[0, 4, 5, 3], [0, 3, 4, 4], [5, 3, 0, 4]];
// the rocking 6/8 feel of a shanty: long-short pairs on a 16-step bar
const R_JIG = ["x..x.xx..x.xx..x", "x.xx..x.xx..x...", "x..x..x.x..x..x.", "x.x..x.x.x..x.x."], R_SLOW = ["x.......x...x...", "x...x.......x...", "x.....x.x.......", "x.......x.x.x..."], R_FAST = ["x.x.x.x.x.x.x.x.", "xx.x.xx.x.x.xx.x", "x.xxx.x.x.xxx.x.", "x.x.xx.xx.x.x.x."], R_ISLE = ["x..x..x...x.x...", "...x..x...x..x..", "x..x....x..x.x..", "x.x..x..x..x...."];
const S: Record<Band, Style> = {
  shanty: { scale: MIX, lead: "box", lead2: "square", bass: "pick", bassPat: "x..x..x.x..x..x.", pad: "warm", kick: "x.....x.x.....x.", snare: "...x.....x....x.", hat: "x..x..x.x..x..x.", perc: "x..x..x.x..x..x.", percKind: "tamb", swing: 0.12, progs: SHANTY, rhythm: R_JIG, sidechain: 0.1 },
  calypso: { scale: MAJ, lead: "bell", lead2: "pluck", bass: "slap", bassPat: "x..x..x...x.x...", pad: "air", kick: "x...x...x...x...", snare: "...x..x....x..x.", hat: "x.xxx.xxx.xxx.xx", perc: "..x...x...x...x.", percKind: "cowbell", swing: 0.08, arp: "bell", progs: ISLE, rhythm: R_ISLE, sidechain: 0.12 },
  fog: { scale: HMIN, lead: "box", lead2: "bell", bass: "sub", bassPat: "x.....x.....x...", pad: "dark", kick: "x.....x.....x...", snare: "......x.....x...", hat: "..x...x...x...x.", perc: "x.....x.....x...", percKind: "rim", swing: 0.05, progs: MIST, rhythm: R_SLOW, sidechain: 0.08 },
  frost: { scale: DOR, lead: "glass", lead2: "bell", bass: "sub", bassPat: "x.......x...x...", pad: "air", kick: "x.......x.......", snare: "....x.......x...", hat: "..x...x...x...x.", perc: "x...x...x..xx...", percKind: "taiko", swing: 0, arp: "glass", progs: DARK, rhythm: R_SLOW, sidechain: 0.1 },
  ember: { scale: HMIN, lead: "guitar", lead2: "brass", bass: "rolling", bassPat: "xxx.xxx.xxx.xxx.", pad: "dark", kick: "x.x.x.x.x.x.x.x.", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", perc: "x...x...x...x...", percKind: "taiko", swing: 0, chop: true, progs: DARK, rhythm: R_FAST, sidechain: 0.2 },
  ghost: { scale: HMIN, lead: "box", lead2: "glass", bass: "reese", bassPat: "x.......x.......", pad: "dark", kick: "x.......x.......", snare: "........x.......", hat: "..x...x...x...x.", perc: "x.......x...x...", percKind: "rim", swing: 0.06, progs: MIST, rhythm: R_JIG, sidechain: 0.08 },
  mangrove: { scale: DOR, lead: "koto", lead2: "pluck", bass: "slap", bassPat: "x..x.xx...x.x.x.", pad: "warm", kick: "x..x..x...x.....", snare: "....x.......x...", hat: "xxxxxxxxxxxxxxxx", perc: "x.xx.x.xx.x.xx.x", percKind: "shaker", swing: 0.06, arp: "koto", progs: ISLE, rhythm: R_ISLE, sidechain: 0.12 },
  thunder: { scale: DOR, lead: "square", lead2: "brass", bass: "eight", bassPat: "x.x.x.x.x.x.x.x.", pad: "warm", kick: "x.....x.x.....x.", snare: "....x.......x...", hat: "x.xx.xx.xx.xx.x.", perc: "..x...x...x...x.", percKind: "tamb", swing: 0.1, progs: EPIC, rhythm: R_JIG, sidechain: 0.14 },
  gilded: { scale: MAJ, lead: "brass", lead2: "bell", bass: "pick", bassPat: "x...x.x.x...x.x.", pad: "air", kick: "x...x...x...x...", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", perc: "x..x..x...x..x..", percKind: "shaker", swing: 0.04, arp: "bell", progs: HERO, rhythm: R_ISLE, sidechain: 0.12 },
  monsoon: { scale: MPENT, lead: "koto", lead2: "brass", bass: "slap", bassPat: "x..x..x.x..x..x.", pad: "dark", kick: "x..x....x..x....", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", perc: "x.xx.x.xx.x.x.xx", percKind: "taiko", swing: 0.08, progs: DARK, rhythm: R_FAST, sidechain: 0.12 },
  abyss: { scale: LYD, lead: "glass", lead2: "bell", bass: "sub", bassPat: "x.......x.......", pad: "air", kick: "x...x...x...x...", snare: "....x.......x...", hat: "..x...x...x...x.", perc: "x...x...x...x...", percKind: "shaker", swing: 0, arp: "glass", progs: DREAM, rhythm: R_SLOW, sidechain: 0.15 },
  armada: { scale: MIN, lead: "brass", lead2: "saw", bass: "eight", bassPat: "x.x.x.x.x.x.x.x.", pad: "dark", kick: "x...x...x...x...", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.", perc: "x..x..x.x..x..x.", percKind: "taiko", swing: 0, arp: "saw", chop: true, progs: EPIC, rhythm: R_FAST, sidechain: 0.2 },
};
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
function rng(seed: number) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return (s >>> 8) / 16777216; }; }

export class BrineMusic {
  private ctx: AudioContext | null = null; private out: GainNode | null = null; private bus: GainNode | null = null; private rev: GainNode | null = null; private noise: AudioBuffer | null = null;
  private timer = 0; private next = 0; private step = 0; private sps = 0.12; private lite = false;
  private score: Score | null = null; private key = ""; private st: Style = S.shanty;
  private progA: number[] = []; private progB: number[] = []; private melA: (number | null)[] = []; private melB: (number | null)[] = []; private lap = -1;
  playing = false;

  menu(band: Band = "shanty") { this.play({ band, bpm: 108, root: 55, seed: 2027, heat: 0 }); }
  play(s: Score) {
    const key = `${s.band}-${s.seed}-${s.heat}`;
    if (key === this.key && this.playing) return;
    this.stop(0.6);
    this.key = key; this.score = s; this.st = S[s.band] ?? S.shanty;
    const bpm = s.band === "ember" ? Math.max(138, s.bpm) : s.bpm;
    this.sps = 60 / (bpm * (s.heat === 2 ? 1.05 : s.heat === 0 ? 0.9 : 1)) / 4;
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
    this.out.gain.setTargetAtTime(this.score?.heat === 0 ? 0.42 : 0.56, c.currentTime + 0.05, 0.45);
    // everything but the kick runs through a bus the kick ducks (the pumping "sidechain" of dance music)
    this.bus = c.createGain(); this.bus.gain.value = 1; this.bus.connect(this.out);
    const ro = audio.reverbOut; this.rev = c.createGain(); this.rev.gain.value = this.lite ? 0 : 0.28; this.bus.connect(this.rev); if (ro) this.rev.connect(ro);
    if (!this.noise) { const nb = c.createBuffer(1, c.sampleRate, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = nb; }
    this.next = c.currentTime + 0.12; this.step = 0; this.playing = true;
    this.timer = window.setInterval(() => this.schedule(), this.lite ? 50 : 25);
  }
  stop(fade = 0.5) {
    this.playing = false; clearInterval(this.timer);
    const o = this.out, c = this.ctx;
    if (o && c) { o.gain.setTargetAtTime(0.0001, c.currentTime, fade / 3); window.setTimeout(() => { try { o.disconnect(); } catch { /* gone */ } }, fade * 1000 + 300); }
    this.out = null; this.bus = null; this.key = "";
  }
  pause() { const s = this.score; this.stop(0.2); this.score = s; }
  resume() { if (this.score && !this.playing) { const s = this.score; this.key = ""; this.play(s); } }
  dispose() { this.stop(0.2); this.score = null; }
  /** raise or lower the heat without restarting the song's seed (boss appears, last stretch) */
  setHeat(h: 0 | 1 | 2) { if (this.score && this.score.heat !== h) this.play({ ...this.score, heat: h }); }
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
    // sections: 0 groove, 1 build, 2 drop, 3 breather (a boss duel never breathes)
    const drop = section === 2 || (heat === 2 && section !== 1), build = section === 1, brk = section === 3 && heat !== 2;
    const ch = (drop ? this.progB : this.progA)[bar % 4];
    const root = this.note(ch, -1), third = this.note(ch + 2, -1), fifth = this.note(ch + 4, -1);
    const hit = (p: string | undefined) => !!p && p[s] !== ".";
    if (s === 0 && st.pad !== "none" && (heat > 0 || bar % 2 === 0)) this.pad([root + 12, third + 12, fifth + 12], t, sp * 16 * (heat === 0 ? 2 : 1) * 0.98, brk ? 0.034 : 0.022, st.pad);
    if (lapBar === 15 && s === 10 && heat > 0) this.revRiff(root + 24, t);
    if (lapBar % 8 === 7 && s === 0 && heat > 0) this.riser(t, sp * 16);
    // drums
    if (heat === 0) { if (s === 0 && bar % 2 === 0) this.kick(t, 0.42); if (s === 8) this.hat(t, 0.2, false); }
    else {
      const kOn = hit(st.kick) && !(brk && s !== 0) && !(build && lapBar % 8 >= 6 && s % 4 !== 0);
      if (kOn) { this.kick(t, 0.85); this.duck(t, st.sidechain * (drop ? 1 : 0.6)); }
      if (build && lapBar % 8 >= 6 && s % 2 === 0) this.snare(t, 0.25 + (s / 16) * 0.35, st.lead === "pulse");
      if (hit(st.snare) && !brk) this.snare(t, 0.66, st.lead === "pulse");
      if ((hit(st.hat) || (drop && s % 2 === 1)) && !(brk && s % 4 !== 2)) this.hat(t, 0.38, s === 14 && drop);
      if (st.perc && hit(st.perc) && !this.lite && !brk) this.perc(st.percKind!, t);
      if (drop && s === 15 && bar % 4 === 3) { this.snare(t, 0.45, false); this.snare(t + sp * 0.5, 0.55, false); }
    }
    // bass
    if (heat > 0 && hit(st.bassPat) && !(brk && s % 8 !== 0)) this.bass(st.bass, (s % 8 === 4 && st.bass !== "sub" && st.bass !== "reese" ? fifth : root) - 12, t, sp * (st.bass === "sub" || st.bass === "reese" ? 6 : 1.4), drop ? 0.085 : 0.068, s);
    else if (heat === 0 && s === 0) this.bass("sub", root - 12, t, sp * 12, 0.05, 0);
    // stabs and arpeggios
    if (st.chop && heat > 0 && (s === 2 || s === 10) && !brk && drop) for (const n of [root + 12, third + 12, fifth + 12]) this.voice("pluck", n, t, sp * 1.2, 0.012);
    if (st.arp && heat > 0 && !brk && (drop || build || s % 2 === 0)) { const seq = [root + 24, fifth + 24, third + 24 + 12, fifth + 24]; this.voice(st.arp, seq[(drop ? s : s >> 1) % 4], t, sp * 0.8, 0.011); }
    if (st.lead === "guitar" && drop && (s === 0 || s === 6 || s === 10) && bar % 2 === 0) for (const n of [root + 12, fifth + 12]) this.voice("guitar", n, t, sp * (s === 0 ? 3 : 1.6), 0.02);
    // the tune
    const mel = drop ? this.melB : this.melA, k = (bar % 2) * 16 + s, d = mel[k];
    if (d !== null && (heat > 0 || s % 4 === 0) && !(brk && bar % 2 === 1) && !(build && bar % 2 === 1)) {
      let len = 1; while (len < 4 && mel[(k + len) % 32] === null) len++;
      this.voice(drop ? st.lead2 : st.lead, this.note(ch + d, drop ? 1 : 0) + 12, t, sp * len * 0.95, heat === 0 ? 0.024 : drop ? 0.04 : 0.034);
    }
    if (heat === 2 && s === 12 && bar % 2 === 1) this.voice("brass", root + 12, t, sp * 3, 0.04);
  }
  // ---------------------------------------------------------------- instruments
  private env(t: number, a: number, d: number, peak: number, to: AudioNode) {
    const g = this.ctx!.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); g.connect(to); return g;
  }
  private osc(type: OscillatorType, f: number, t: number, end: number, to: AudioNode, det = 0) { const o = this.ctx!.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(to); o.start(t); o.stop(end); return o; }
  private noiseAt(t: number, dur: number, to: AudioNode) { const n = this.ctx!.createBufferSource(); n.buffer = this.noise; n.connect(to); n.start(t, Math.random() * 0.6); n.stop(t + dur); return n; }
  private filt(type: BiquadFilterType, f: number, q: number, to: AudioNode) { const b = this.ctx!.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; }
  private duck(t: number, amt: number) { if (!this.bus || amt <= 0) return; const g = this.bus.gain; g.cancelScheduledValues(t); g.setValueAtTime(1 - amt * 0.55, t); g.linearRampToValueAtTime(1, t + this.sps * 3.2); }
  private kick(t: number, v: number) {
    const c = this.ctx!, o = c.createOscillator(), g = this.env(t, 0.003, 0.3, 0.9 * v, this.out!);
    o.type = "sine"; o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.11); o.connect(g); o.start(t); o.stop(t + 0.38);
    const ck = this.env(t, 0.001, 0.02, 0.18 * v, this.out!); this.noiseAt(t, 0.03, this.filt("highpass", 2500, 0.7, ck));
  }
  private snare(t: number, v: number, chip: boolean) {
    const g = this.env(t, 0.002, chip ? 0.08 : 0.17, 0.42 * v, this.bus!); this.noiseAt(t, 0.22, this.filt(chip ? "highpass" : "bandpass", chip ? 3000 : 2100, 0.8, g));
    if (!chip) { const g2 = this.env(t, 0.002, 0.08, 0.24 * v, this.bus!); this.osc("triangle", 200, t, t + 0.1, g2); }
  }
  private hat(t: number, v: number, open: boolean) { const g = this.env(t, 0.001, open ? 0.22 : 0.04, 0.19 * v, this.bus!); this.noiseAt(t, open ? 0.24 : 0.05, this.filt("highpass", 8200, 0.7, g)); }
  private perc(kind: Perc, t: number) {
    switch (kind) {
      case "shaker": { const g = this.env(t, 0.012, 0.05, 0.06, this.bus!); this.noiseAt(t, 0.07, this.filt("highpass", 5600, 0.6, g)); break; }
      case "clap": { for (let k = 0; k < 3; k++) { const g = this.env(t + k * 0.011, 0.001, 0.05 + k * 0.03, 0.14, this.bus!); this.noiseAt(t + k * 0.011, 0.12, this.filt("bandpass", 1500, 1.2, g)); } break; }
      case "taiko": { const c = this.ctx!, o = c.createOscillator(), g = this.env(t, 0.003, 0.32, 0.4, this.out!); o.type = "sine"; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(58, t + 0.2); o.connect(g); o.start(t); o.stop(t + 0.4); const g2 = this.env(t, 0.001, 0.05, 0.12, this.out!); this.noiseAt(t, 0.06, this.filt("bandpass", 700, 1, g2)); break; }
      case "rim": { const g = this.env(t, 0.001, 0.035, 0.12, this.bus!); this.noiseAt(t, 0.05, this.filt("bandpass", 3600, 3, g)); break; }
      case "tamb": { const g = this.env(t, 0.002, 0.09, 0.08, this.bus!); this.noiseAt(t, 0.11, this.filt("bandpass", 7200, 2, g)); break; }
      case "noise": { const g = this.env(t, 0.001, 0.07, 0.1, this.bus!); this.noiseAt(t, 0.08, this.filt("bandpass", 900, 0.8, g)); break; }
      case "cowbell": { const g = this.env(t, 0.001, 0.12, 0.06, this.bus!), bp = this.filt("bandpass", 800, 3, g); this.osc("square", 545, t, t + 0.15, bp); this.osc("square", 815, t, t + 0.15, bp); break; }
    }
  }
  private bass(kind: Bass, m: number, t: number, dur: number, v: number, s: number) {
    const f = mtof(m), end = t + dur + 0.1, B = this.bus!;
    switch (kind) {
      case "acid": { const g = this.env(t, 0.003, dur * 0.7, v * 0.9, B), lp = this.filt("lowpass", 300, 9, g); lp.frequency.setValueAtTime(s % 3 === 0 ? 2600 : 1400, t); lp.frequency.exponentialRampToValueAtTime(240, t + 0.14); this.osc("sawtooth", f, t, end, lp); break; }
      case "reese": { const g = this.env(t, 0.02, dur * 0.9, v * 1.0, B), lp = this.filt("lowpass", 520, 2, g); this.osc("sawtooth", f, t, end, lp, -14); if (!this.lite) this.osc("sawtooth", f, t, end, lp, 14); this.osc("sine", f / 2, t, end, g); break; }
      case "sub": { const g = this.env(t, 0.02, dur, v * 1.3, B); this.osc("sine", f, t, end, g); break; }
      case "eight": { const g = this.env(t, 0.004, dur * 0.8, v * 1.1, B), lp = this.filt("lowpass", 900, 3, g); lp.frequency.exponentialRampToValueAtTime(320, t + dur); this.osc("sawtooth", f, t, end, lp); this.osc("sine", f / 2, t, end, g); break; }
      case "pick": { const g = this.env(t, 0.003, dur * 0.7, v * 0.9, B), lp = this.filt("lowpass", 1100, 2, g); lp.frequency.exponentialRampToValueAtTime(380, t + dur); this.osc("sawtooth", f, t, end, lp); break; }
      case "slap": { const g = this.env(t, 0.002, dur * 0.6, v * 1.1, B), lp = this.filt("lowpass", 2400, 3, g); lp.frequency.exponentialRampToValueAtTime(500, t + 0.12); this.osc("sawtooth", f, t, end, lp); this.osc("sine", f / 2, t, end, g); break; }
      case "chip": { const g = this.env(t, 0.002, dur * 0.8, v * 0.9, B); this.osc("triangle", f, t, end, g); break; }
      case "rolling": { const g = this.env(t, 0.004, dur * 0.6, v * 1.0, B), lp = this.filt("lowpass", 700, 4, g); lp.frequency.exponentialRampToValueAtTime(260, t + dur); this.osc("sawtooth", f, t, end, lp); this.osc("sine", f, t, end, g); break; }
    }
  }
  private voice(kind: Lead, m: number, t: number, dur: number, v: number) {
    const c = this.ctx!, f = mtof(m), end = t + dur + 0.35, B = this.bus!;
    const vib = (o: OscillatorNode, rate: number, depth: number, at: number) => { if (this.lite) return; const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = rate; lg.gain.value = f * depth; l.connect(lg); lg.connect(o.frequency); l.start(at); l.stop(end); };
    switch (kind) {
      case "saw": {
        // a supersaw: three detuned saws through a bright filter
        const g = this.env(t, 0.01, dur, v * 0.75, B), lp = this.filt("lowpass", 4200, 0.8, g);
        this.osc("sawtooth", f, t, end, lp, -12); this.osc("sawtooth", f, t, end, lp, 12); if (!this.lite) this.osc("sawtooth", f * 2, t, end, this.env(t, 0.01, dur, v * 0.18, B), 5);
        break;
      }
      case "pluck": { const g = this.env(t, 0.002, Math.min(0.32, dur), v * 1.1, B), lp = this.filt("lowpass", 3600, 2, g); lp.frequency.exponentialRampToValueAtTime(700, t + 0.2); this.osc("sawtooth", f, t, end, lp); this.osc("square", f, t, end, lp, 7); break; }
      case "square": { const g = this.env(t, 0.004, dur, v * 0.7, B), lp = this.filt("lowpass", 2400, 1, g); const o = this.osc("square", f, t, end, lp); vib(o, 5.5, 0.006, t + 0.1); break; }
      case "bell": { const g = this.env(t, 0.002, Math.min(1.2, dur * 2), v * 0.9, B); this.osc("sine", f * 2, t, end + 0.4, g); this.osc("sine", f * 5.4, t, t + 0.3, this.env(t, 0.001, 0.25, v * 0.25, B)); break; }
      case "koto": { const g = this.env(t, 0.001, Math.min(0.6, dur * 1.4), v * 1.2, B), lp = this.filt("lowpass", 3000, 3, g); lp.frequency.exponentialRampToValueAtTime(900, t + 0.3); const o = this.osc("triangle", f * 2, t, end, lp); o.frequency.setValueAtTime(f * 2 * 1.03, t); o.frequency.exponentialRampToValueAtTime(f * 2, t + 0.06); this.osc("sawtooth", f * 2, t, t + 0.08, this.env(t, 0.001, 0.05, v * 0.3, B)); break; }
      case "guitar": { const g = this.env(t, 0.004, dur, v * 0.9, B), ws = this.filt("lowpass", 2400, 3, g); this.osc("sawtooth", f, t, end, ws, -12); this.osc("square", f * 1.5, t, end, ws, 10); break; }
      case "pulse": { const g = this.env(t, 0.002, dur * 0.85, v * 0.7, B); this.osc("square", f, t, end, g); break; }
      case "brass": { const g = this.env(t, 0.035, dur, v, B), lp = this.filt("lowpass", 900, 2, g); lp.frequency.setValueAtTime(700, t); lp.frequency.linearRampToValueAtTime(2800, t + 0.08); lp.frequency.exponentialRampToValueAtTime(1200, t + dur); this.osc("sawtooth", f, t, end, lp, -6); this.osc("sawtooth", f, t, end, lp, 6); break; }
      case "box": { const g = this.env(t, 0.001, Math.min(1.4, dur * 2.2), v * 0.85, B); this.osc("sine", f * 2, t, end + 0.6, g); this.osc("sine", f * 6.02, t, t + 0.25, this.env(t, 0.001, 0.18, v * 0.3, B)); this.osc("triangle", f * 4, t, t + 0.5, this.env(t, 0.001, 0.4, v * 0.18, B)); break; }
      case "glass": { const g = this.env(t, 0.01, dur + 0.5, v * 0.8, B); const o = this.osc("triangle", f * 2, t, end + 0.4, g); vib(o, 4.5, 0.004, t + 0.2); this.osc("sine", f * 4, t, t + 0.4, this.env(t, 0.002, 0.3, v * 0.2, B)); break; }
    }
  }
  private pad(notes: number[], t: number, dur: number, v: number, kind: "warm" | "air" | "dark") {
    const g = this.ctx!.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + Math.min(0.8, dur * 0.3)); g.gain.setValueAtTime(v, t + dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + dur); g.connect(this.bus!);
    const lp = this.filt("lowpass", kind === "air" ? 2600 : kind === "dark" ? 800 : 1300, 0.7, g);
    for (const n of notes) { this.osc(kind === "air" ? "triangle" : "sawtooth", mtof(n), t, t + dur + 0.05, lp, -7); if (!this.lite) this.osc(kind === "air" ? "sine" : "sawtooth", mtof(n + (kind === "air" ? 12 : 0)), t, t + dur + 0.05, lp, 7); }
  }
  /** the signature: a rising three-note "rev" into every drop */
  private revRiff(m: number, t: number) {
    for (let k = 0; k < 3; k++) {
      const at = t + this.sps * k * 2, g = this.env(at, 0.01, 0.16, 0.045, this.bus!), lp = this.filt("lowpass", 2400, 2, g);
      this.osc("sawtooth", mtof(m - 12 + [0, 5, 12][k]), at, at + 0.2, lp);
    }
  }
  private riser(t: number, dur: number) {
    if (this.lite) return;
    const g = this.ctx!.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + dur); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.05); g.connect(this.bus!);
    const bp = this.filt("bandpass", 400, 3, g); bp.frequency.exponentialRampToValueAtTime(6000, t + dur);
    this.noiseAt(t, dur + 0.05, bp);
  }
}
