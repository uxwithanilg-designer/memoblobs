// Lanternlost — the sounds of the halls, synthesised live and placed round you: the buzz of the fluorescent lights
// (louder under a burning lamp, dead quiet in a blackout), the room tone of a building that goes on forever, the
// floor's own machinery (conveyor belts whirring, a train rumbling closer down its tunnel, steam pipes), your breath
// (heavier as you tire, held while you hide), your heartbeat (it starts when something is near and races as it closes
// in), and every thing that walks with its own voice — the Hummer's electric drone, the Skitter's clicking, the
// Howlers' panting, the Drifter's whisper, your Echo's footsteps a few seconds late — panned left or right by where it
// is and muffled through the walls.
import { audio } from "@/lib/audio";
import { clamp } from "./core";
import { clearLine } from "./path";
import type { Sim } from "./sim";
import type { MonKind } from "./worlds";

interface MVoice { kind: MonKind; g: GainNode; pan: StereoPannerNode; bp: BiquadFilterNode; osc: OscillatorNode | null; lfo: OscillatorNode }

export class LnEngine {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private hum: { g: GainNode; o: OscillatorNode } | null = null;
  private hiss: { g: GainNode } | null = null;
  private room: { g: GainNode } | null = null;
  private mach: { g: GainNode; bp: BiquadFilterNode } | null = null;
  private breath: { g: GainNode } | null = null;
  private voices: MVoice[] = [];
  private srcs: AudioScheduledSourceNode[] = [];
  private buf: AudioBuffer | null = null;
  private paused = false;
  private beatT = 0; private breathPh = 0;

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
    // the lights: a 120 Hz buzz with its harmonics, and a thin hiss
    { const o = c.createOscillator(), bp = c.createBiquadFilter(), g = c.createGain(); o.type = "sawtooth"; o.frequency.value = 120; bp.type = "bandpass"; bp.frequency.value = 1900; bp.Q.value = 2.5; g.gain.value = 0; o.connect(bp); bp.connect(g); g.connect(this.out); o.start(); this.srcs.push(o); this.hum = { g, o }; }
    { const s = noise(0.3), hp = c.createBiquadFilter(), g = c.createGain(); hp.type = "highpass"; hp.frequency.value = 6000; g.gain.value = 0; s.connect(hp); hp.connect(g); g.connect(this.out); this.hiss = { g }; }
    { const s = noise(1.1), lp = c.createBiquadFilter(), g = c.createGain(); lp.type = "lowpass"; lp.frequency.value = 140; g.gain.value = 0; s.connect(lp); lp.connect(g); g.connect(this.out); this.room = { g }; }
    { const s = noise(0.7), bp = c.createBiquadFilter(), g = c.createGain(); bp.type = "bandpass"; bp.frequency.value = 300; bp.Q.value = 2; g.gain.value = 0; s.connect(bp); bp.connect(g); g.connect(this.out); this.mach = { g, bp }; }
    { const s = noise(1.4), bp = c.createBiquadFilter(), g = c.createGain(); bp.type = "bandpass"; bp.frequency.value = 900; bp.Q.value = 1.2; g.gain.value = 0; s.connect(bp); bp.connect(g); g.connect(this.out); this.breath = { g }; }
    return true;
  }
  private voice(kind: MonKind): MVoice {
    const c = this.ctx!;
    const g = c.createGain(); g.gain.value = 0;
    const pan = c.createStereoPanner(); g.connect(pan); pan.connect(this.out!);
    const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 4;
    const am = c.createGain(); am.gain.value = 0.5;
    const lfo = c.createOscillator(), lg = c.createGain(); lg.gain.value = 0.5; lfo.connect(lg); lg.connect(am.gain); lfo.start();
    let osc: OscillatorNode | null = null;
    if (kind === "hummer" || kind === "warden" || kind === "grinner") {
      // a tonal drone (the Hummer's tube, the Warden's lamp, the Grinner's low giggle)
      osc = c.createOscillator(); osc.type = kind === "grinner" ? "triangle" : "sawtooth";
      osc.frequency.value = kind === "hummer" ? 98 : kind === "warden" ? 55 : 180;
      bp.frequency.value = kind === "hummer" ? 700 : kind === "warden" ? 260 : 600;
      osc.connect(bp); osc.start(); this.srcs.push(osc);
      lfo.frequency.value = kind === "grinner" ? 5 : 0.7;
    } else {
      const src = c.createBufferSource(); src.buffer = this.buf; src.loop = true; src.start(0, Math.random());
      bp.frequency.value = kind === "skitter" ? 3200 : kind === "howler" ? 700 : kind === "drifter" ? 1600 : 900;
      src.connect(bp); this.srcs.push(src);
      lfo.frequency.value = kind === "skitter" ? 16 : kind === "howler" ? 3.2 : 0.35;
    }
    bp.connect(am); am.connect(g);
    this.srcs.push(lfo);
    return { kind, g, pan, bp, osc, lfo };
  }
  pause(on: boolean) {
    this.paused = on;
    if (this.ctx && this.out) this.out.gain.setTargetAtTime(on ? 0 : 1, this.ctx.currentTime, 0.1);
  }
  private thump(t: number, k: number) {
    const c = this.ctx!;
    for (const [dt, g0] of [[0, 1], [0.16, 0.7]]) {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(70, t + dt); o.frequency.exponentialRampToValueAtTime(38, t + dt + 0.12);
      g.gain.setValueAtTime(0.0001, t + dt); g.gain.linearRampToValueAtTime(0.5 * k * g0, t + dt + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.18);
      o.connect(g); g.connect(this.out!); o.start(t + dt); o.stop(t + dt + 0.22);
    }
  }

  /** `rot`: the camera's tilt (so left and right stay left and right on screen) */
  update(s: Sim, rot: number, dt: number, on: boolean) {
    if (!on && !this.ctx) return;
    if (!this.ensure()) return;
    const c = this.ctx!, now = c.currentTime, p = s.p;
    if (!this.paused) this.out!.gain.setTargetAtTime(on ? 1 : 0, now, 0.3);
    if (!on || this.paused) return;
    const sm = (g: AudioParam, v: number, k = 0.25) => g.setTargetAtTime(v, now, k);
    const lit = s.litAt(p.x, p.y);
    sm(this.hum!.g.gain, s.powerOn ? (lit ? 0.035 : 0.012) : 0, 0.4);
    this.hum!.o.frequency.setTargetAtTime(120 + Math.sin(now * 0.7) * 1.5, now, 0.5);
    sm(this.hiss!.g.gain, s.powerOn ? 0.012 : 0.004, 0.6);
    sm(this.room!.g.gain, 0.13, 1);
    // the floor's machinery: belts, trains, steam
    let mk = 0, mf = 300;
    for (const hz of s.L.haz) {
      const d = Math.hypot(hz.x + hz.w / 2 - p.x, hz.y + hz.h / 2 - p.y);
      if (hz.kind === "conveyor") { mk = Math.max(mk, 0.05 * clamp(1 - d / 8, 0, 1)); mf = 380; }
      if (hz.kind === "train" && (hz.warn || hz.on)) { mk = Math.max(mk, (hz.on ? 0.22 : 0.1) * clamp(1 - d / 16, 0, 1)); mf = 160; }
      if (hz.kind === "steam" && hz.on) { mk = Math.max(mk, 0.08 * clamp(1 - d / 6, 0, 1)); mf = 2600; }
    }
    sm(this.mach!.g.gain, mk, 0.15); this.mach!.bp.frequency.setTargetAtTime(mf, now, 0.2);
    // your breath
    this.breathPh += dt * (p.mode === "run" ? 3.2 : p.tired ? 2.6 : 1.1);
    const bk = p.hidden >= 0 ? 0.008 : p.tired ? 0.13 : p.mode === "run" ? 0.07 : 0.012;
    sm(this.breath!.g.gain, bk * (0.4 + 0.6 * Math.max(0, Math.sin(this.breathPh))), 0.05);
    // what walks
    while (this.voices.length < Math.min(7, s.ms.length)) this.voices.push(this.voice(s.ms[this.voices.length].kind));
    const cr = Math.cos(rot), sr = Math.sin(rot);
    let nearest = 99;
    s.ms.forEach((m, i) => {
      const d = Math.hypot(m.x - p.x, m.y - p.y);
      const active = m.state !== "wait" && m.state !== "disguise" && m.kind !== "watcher";
      if (active && m.state !== "stun") nearest = Math.min(nearest, d * (m.kind === "drifter" ? 1.3 : 1));
      const v = this.voices[i]; if (!v) return;
      const wall = m.kind === "drifter" || clearLine(p.x, p.y, m.x, m.y, s.opaque) ? 1 : 0.35;
      const chase = m.state === "chase" || m.state === "charge";
      const base = !active || m.state === "stun" ? 0 : m.kind === "hummer" ? (chase ? 0.2 : 0.11) : m.kind === "skitter" ? (chase ? 0.3 : 0.16) : m.kind === "howler" ? (m.state === "rest" ? 0.26 : chase ? 0.18 : 0.08) : m.kind === "warden" ? 0.18 : m.kind === "grinner" ? (m.frozen ? 0 : chase ? 0.14 : 0.05) : m.kind === "drifter" ? 0.12 : m.kind === "echo" ? 0.06 : 0.08;
      sm(v.g.gain, base * Math.max(0, 1 - d / 15) * wall, 0.12);
      v.bp.frequency.setTargetAtTime((v.kind === "skitter" ? 3200 : v.kind === "howler" ? 700 : v.kind === "hummer" ? 700 : v.kind === "warden" ? 260 : v.kind === "drifter" ? 1600 : 600) * (chase ? 1.3 : 1) * (wall < 1 ? 0.55 : 1), now, 0.2);
      if (v.osc && v.kind === "hummer") v.osc.frequency.setTargetAtTime(chase ? 131 : 98, now, 0.3);
      const dx = m.x - p.x, dy = m.y - p.y, sx = dx * cr + dy * sr;
      v.pan.pan.setTargetAtTime(d < 0.5 ? 0 : clamp((sx / d) * Math.min(1, d / 3), -1, 1) * 0.9, now, 0.1);
    });
    // the heartbeat: from 9 tiles in, faster as it closes
    if (nearest < 9 && s.caughtT <= 0) {
      this.beatT -= dt;
      if (this.beatT <= 0) { const k = 1 - nearest / 9; this.beatT = 1.0 - k * 0.6; this.thump(now + 0.02, 0.35 + k * 0.65); }
    } else this.beatT = Math.min(this.beatT, 0.2);
  }
  dispose() {
    for (const s of this.srcs) try { s.stop(); } catch { /* stopped */ }
    this.srcs = [];
    try { this.out?.disconnect(); } catch { /* gone */ }
    this.ctx = null; this.out = null; this.voices = [];
  }
}
