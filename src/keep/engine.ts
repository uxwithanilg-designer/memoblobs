// Ashkeep — the sounds of the dungeon, synthesised live and placed round you. The weather outside (rain at the arrow
// slits, wind moaning through the stone, the storm), the keep itself (a deep room tone, water dripping somewhere in
// the dark, the crackle of the torch you pass), your breath (heavier as you tire, held while you hide), your
// heartbeat (it starts when something is near and races as it closes in), each creature's breathing, rasping and
// chittering, panned left or right by where it is and quieter through the walls, and on a Silver Bell stage the bell
// somewhere in the dungeon, ringing its tune — follow it.
import { audio } from "@/lib/audio";
import type * as THREE from "three";
import { clearLine } from "./path";
import type { Sim } from "./sim";
import { WORLDS } from "./worlds";

interface CVoice { src: AudioBufferSourceNode; bp: BiquadFilterNode; g: GainNode; pan: StereoPannerNode; lfo: OscillatorNode }

export class AkEngine {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private rain: { g: GainNode; hp: BiquadFilterNode } | null = null;
  private wind: { g: GainNode; bp: BiquadFilterNode } | null = null;
  private room: { g: GainNode } | null = null;
  private breath: { g: GainNode; bp: BiquadFilterNode } | null = null;
  private voices: CVoice[] = [];
  private srcs: AudioScheduledSourceNode[] = [];
  private buf: AudioBuffer | null = null;
  private paused = false;
  private beatT = 0; private boxT = 0; private boxI = 0; private breathPh = 0; private dripT = 1; private crackT = 0;

  private ensure(): boolean {
    if (this.ctx) return true;
    const c = audio.ensure();
    const dest = audio.sfxOut;
    if (!c || !dest) return false;
    this.ctx = c;
    this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(dest);
    const len = c.sampleRate * 2;
    const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
    this.buf = buf;
    const noise = (start = 0) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, start); this.srcs.push(s); return s; };
    { const s = noise(0), hp = c.createBiquadFilter(), g = c.createGain(); hp.type = "highpass"; hp.frequency.value = 1800; g.gain.value = 0; s.connect(hp); hp.connect(g); g.connect(this.out); this.rain = { g, hp }; }
    { const s = noise(0.5), bp = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain(); bp.type = "bandpass"; bp.frequency.value = 400; bp.Q.value = 1.5; g.gain.value = 0; lfo.frequency.value = 0.12; lg.gain.value = 220; lfo.connect(lg); lg.connect(bp.frequency); lfo.start(); this.srcs.push(lfo); s.connect(bp); bp.connect(g); g.connect(this.out); this.wind = { g, bp }; }
    { const s = noise(1.1), lp = c.createBiquadFilter(), g = c.createGain(); lp.type = "lowpass"; lp.frequency.value = 120; g.gain.value = 0; s.connect(lp); lp.connect(g); g.connect(this.out); this.room = { g }; }
    { const s = noise(1.4), bp = c.createBiquadFilter(), g = c.createGain(); bp.type = "bandpass"; bp.frequency.value = 900; bp.Q.value = 1.2; g.gain.value = 0; s.connect(bp); bp.connect(g); g.connect(this.out); this.breath = { g, bp }; }
    return true;
  }
  private voice(): CVoice {
    const c = this.ctx!, src = c.createBufferSource(); src.buffer = this.buf; src.loop = true; src.start(0, Math.random());
    const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 500; bp.Q.value = 3;
    const am = c.createGain(); am.gain.value = 0.5;
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.4; lg.gain.value = 0.5; lfo.connect(lg); lg.connect(am.gain); lfo.start();
    const g = c.createGain(); g.gain.value = 0;
    const pan = c.createStereoPanner();
    src.connect(bp); bp.connect(am); am.connect(g); g.connect(pan); pan.connect(this.out!);
    this.srcs.push(src, lfo);
    return { src, bp, g, pan, lfo };
  }
  pause(on: boolean) {
    this.paused = on;
    if (this.ctx && this.out) this.out.gain.setTargetAtTime(on ? 0 : 1, this.ctx.currentTime, 0.1);
  }
  /** one beat of your heart (two thumps) */
  private thump(t: number, k: number) {
    const c = this.ctx!;
    for (const [dt, g0] of [[0, 1], [0.16, 0.7]]) {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(70, t + dt); o.frequency.exponentialRampToValueAtTime(38, t + dt + 0.12);
      g.gain.setValueAtTime(0.0001, t + dt); g.gain.linearRampToValueAtTime(0.5 * k * g0, t + dt + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.18);
      o.connect(g); g.connect(this.out!); o.start(t + dt); o.stop(t + dt + 0.22);
    }
  }
  private box(t: number, f: number, pan: number, k: number) {
    const c = this.ctx!, p = c.createStereoPanner(); p.pan.value = pan; p.connect(this.out!);
    for (const [mul, gg, dur] of [[1, 0.24, 1.8], [2.4, 0.09, 0.9], [5.95, 0.04, 0.4]]) {
      const o = c.createOscillator(), g = c.createGain(); o.type = "sine"; o.frequency.value = f * mul;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gg * k, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(p); o.start(t); o.stop(t + dur + 0.05);
    }
  }

  /** a drop of water falling into a puddle somewhere */
  private drip(t: number, pan: number, k: number) {
    const c = this.ctx!, p = c.createStereoPanner(); p.pan.value = pan; p.connect(this.out!);
    const o = c.createOscillator(), g = c.createGain(), f = 900 + Math.random() * 900;
    o.type = "sine"; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.4, t + 0.07);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09 * k, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.15);
  }
  /** one crackle of a burning torch */
  private crackle(t: number, pan: number, k: number) {
    const c = this.ctx!, n = c.createBufferSource(), hp = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner();
    n.buffer = this.buf; hp.type = "highpass"; hp.frequency.value = 1800 + Math.random() * 2500; p.pan.value = pan;
    n.connect(hp); hp.connect(g); g.connect(p); p.connect(this.out!);
    const dur = 0.012 + Math.random() * 0.03;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.22 * k, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.start(t, Math.random() * 1.5); n.stop(t + dur + 0.02);
  }

  update(s: Sim, cam: THREE.Camera, dt: number, on: boolean) {
    if (!on && !this.ctx) return;
    if (!this.ensure()) return;
    const c = this.ctx!, now = c.currentTime, W = WORLDS[s.def.w], p = s.p;
    if (!this.paused) this.out!.gain.setTargetAtTime(on ? 1 : 0, now, 0.3);
    if (!on || this.paused) return;
    const sm = (g: AudioParam, v: number, k = 0.25) => g.setTargetAtTime(v, now, k);
    const storm = W.weather === "storm", rain = storm || W.weather === "rain", windy = W.weather === "wind" || W.weather === "snow" || W.weather === "ash";
    sm(this.rain!.g.gain, rain ? (storm ? 0.09 : 0.06) : 0, 1);
    sm(this.wind!.g.gain, windy ? 0.1 : storm ? 0.05 : 0.025, 1);
    sm(this.room!.g.gain, 0.12, 1);
    // your breath: heavier when tired, held while hiding
    this.breathPh += dt * (p.mode === "run" ? 3.2 : p.tired ? 2.6 : 1.1);
    const bk = p.hidden >= 0 ? 0.01 : p.tired ? 0.13 : p.mode === "run" ? 0.07 : 0.015;
    sm(this.breath!.g.gain, bk * (0.4 + 0.6 * Math.max(0, Math.sin(this.breathPh))), 0.05);
    // the creatures, and how close the nearest is
    const R = { x: 0, z: 0 };
    { const e = cam.matrixWorld.elements; R.x = e[0]; R.z = e[2]; }
    while (this.voices.length < s.cs.length && this.voices.length < 6) this.voices.push(this.voice());
    let nearest = 99;
    s.cs.forEach((cr, i) => {
      const d = Math.hypot(cr.x - p.x, cr.y - p.y);
      if (cr.state !== "wait" && cr.state !== "sleep") nearest = Math.min(nearest, d * (cr.kind === "knight" ? 1.4 : 1));
      const v = this.voices[i]; if (!v) return;
      const wall = clearLine(p.x, p.y, cr.x, cr.y, s.sightSolid) ? 1 : 0.35;
      const chase = cr.state === "chase";
      const base = cr.kind === "knight" ? 0 : cr.kind === "gnawer" ? (chase ? 0.3 : 0.14) : chase ? 0.34 : 0.18;
      const k = cr.state === "wait" ? 0 : base * Math.max(0, 1 - d / 14) * wall;
      sm(v.g.gain, k, 0.15);
      sm(v.bp.frequency, (cr.kind === "gnawer" ? 1400 : 420) * (chase ? 1.35 : 1) * (wall < 1 ? 0.6 : 1), 0.2);
      v.lfo.frequency.setTargetAtTime(chase ? 1.6 : cr.kind === "gnawer" ? 2.4 : 0.45, now, 0.3);
      const dx = cr.x - p.x, dz = cr.y - p.y;
      v.pan.pan.setTargetAtTime(d < 0.5 ? 0 : Math.max(-1, Math.min(1, ((dx * R.x + dz * R.z) / d) * Math.min(1, d / 3))) * 0.9, now, 0.1);
    });
    // the heartbeat: from 9 m in, faster as it closes
    if (nearest < 9 && s.caughtT <= 0) {
      this.beatT -= dt;
      if (this.beatT <= 0) { const k = 1 - nearest / 9; this.beatT = 1.0 - k * 0.6; this.thump(now + 0.02, 0.35 + k * 0.65); }
    } else this.beatT = Math.min(this.beatT, 0.2);
    // water dripping in the dark (the damp depths), torches crackling as you pass
    const wet = W.motes === "drips" || W.rooms.includes("cistern");
    this.dripT -= dt;
    if (this.dripT <= 0) { this.dripT = wet ? 0.6 + Math.random() * 2.2 : 2.5 + Math.random() * 6; this.drip(now + 0.02, Math.random() * 1.6 - 0.8, 0.4 + Math.random() * 0.6); }
    {
      let best = 99, bx = 0, bz = 0;
      for (const l of s.h.lamps) if (l.on && (l.kind === "torch" || l.kind === "fire" || l.kind === "brazier")) { const d = Math.hypot(l.x - p.x, l.y - p.y); if (d < best) { best = d; bx = l.x; bz = l.y; } }
      this.crackT -= dt;
      if (best < 4.5 && this.crackT <= 0) {
        this.crackT = 0.05 + Math.random() * 0.35;
        const dx = bx - p.x, dz = bz - p.y;
        this.crackle(now + 0.01, best < 0.5 ? 0 : Math.max(-1, Math.min(1, (dx * R.x + dz * R.z) / best)) * 0.8, (1 - best / 4.5) * (0.4 + Math.random() * 0.6));
      }
    }
    // the silver bell, on a Silver Bell stage, until you pick it up
    const mb = s.def.type === "echo" ? s.h.items.find((it) => it.kind === "musicbox" && !it.taken) : null;
    if (mb) {
      this.boxT -= dt;
      if (this.boxT <= 0) {
        const tune = [72, 75, 79, 77, 75, 72, 70, 72, 75, 67, 70, 72];
        this.boxT = this.boxI % 12 === 11 ? 1.8 : 0.5;
        const d = Math.hypot(mb.x - p.x, mb.y - p.y), wall = clearLine(p.x, p.y, mb.x, mb.y, s.sightSolid) ? 1 : 0.45;
        const dx = mb.x - p.x, dz = mb.y - p.y;
        const pan = d < 0.5 ? 0 : Math.max(-1, Math.min(1, ((dx * R.x + dz * R.z) / d))) * 0.85;
        this.box(now + 0.02, 440 * Math.pow(2, (tune[this.boxI % 12] - 69) / 12), pan, Math.max(0.12, 1 - d / 26) * wall);
        this.boxI++;
      }
    }
  }
  dispose() {
    for (const s of this.srcs) try { s.stop(); } catch { /* stopped */ }
    this.srcs = [];
    try { this.out?.disconnect(); } catch { /* gone */ }
    this.ctx = null; this.out = null; this.voices = [];
  }
}
