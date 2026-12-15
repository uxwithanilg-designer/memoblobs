// Skydart — the sound of flight, synthesised live. Your plane cuts the air: a bed of wind noise through a band-pass
// that opens and rises with your speed, a thin whistle that sings when you dive fast, the paper fluttering faster as
// you go, a deep rushing roar inside a wind stream and a rising jet-like hiss while you boost. The three nearest
// rival planes get their own whooshes, panned left and right round the camera and pitched by doppler — one passing
// you sweeps from high to low — so you hear a rival coming up on you before you see it.
import { audio } from "@/lib/audio";
import type * as THREE from "three";
import type { Flight, Plane } from "./flight";

interface RVoice { src: AudioBufferSourceNode; bp: BiquadFilterNode; g: GainNode; pan: StereoPannerNode; id: number; lastD: number }

export class SdEngine {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private wind: { bp: BiquadFilterNode; g: GainNode } | null = null;
  private whistle: { bp: BiquadFilterNode; g: GainNode } | null = null;
  private flutter: { am: GainNode; lfo: OscillatorNode; lfoG: GainNode; g: GainNode; hp: BiquadFilterNode } | null = null;
  private roar: { lp: BiquadFilterNode; g: GainNode } | null = null;
  private jet: { bp: BiquadFilterNode; g: GainNode; tone: OscillatorNode; tg: GainNode } | null = null;
  private rivals: RVoice[] = [];
  private srcs: AudioScheduledSourceNode[] = [];
  private paused = false;

  private ensure(): boolean {
    if (this.ctx) return true;
    const c = audio.ensure();
    const dest = audio.sfxOut;
    if (!c || !dest) return false;
    this.ctx = c;
    this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(dest);
    const len = c.sampleRate * 2;
    const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    // pinkish noise
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
    const noise = (start = 0) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, start); this.srcs.push(s); return s; };
    // the wind bed
    {
      const s = noise(0), bp = c.createBiquadFilter(), g = c.createGain();
      bp.type = "bandpass"; bp.frequency.value = 500; bp.Q.value = 0.7; g.gain.value = 0;
      s.connect(bp); bp.connect(g); g.connect(this.out);
      this.wind = { bp, g };
    }
    // the dive whistle
    {
      const s = noise(0.4), bp = c.createBiquadFilter(), g = c.createGain();
      bp.type = "bandpass"; bp.frequency.value = 1800; bp.Q.value = 14; g.gain.value = 0;
      s.connect(bp); bp.connect(g); g.connect(this.out);
      this.whistle = { bp, g };
    }
    // the paper flutter: high noise pulsed fast
    {
      const s = noise(0.9), hp = c.createBiquadFilter(), am = c.createGain(), g = c.createGain(), lfo = c.createOscillator(), lfoG = c.createGain();
      hp.type = "highpass"; hp.frequency.value = 2500; am.gain.value = 0.5; lfo.type = "square"; lfo.frequency.value = 18; lfoG.gain.value = 0.5; g.gain.value = 0;
      lfo.connect(lfoG); lfoG.connect(am.gain); s.connect(hp); hp.connect(am); am.connect(g); g.connect(this.out); lfo.start();
      this.srcs.push(lfo);
      this.flutter = { am, lfo, lfoG, g, hp };
    }
    // the roar inside a wind stream
    {
      const s = noise(1.3), lp = c.createBiquadFilter(), g = c.createGain();
      lp.type = "lowpass"; lp.frequency.value = 260; lp.Q.value = 0.9; g.gain.value = 0;
      s.connect(lp); lp.connect(g); g.connect(this.out);
      this.roar = { lp, g };
    }
    // the boost: a jet hiss and a rising tone
    {
      const s = noise(1.7), bp = c.createBiquadFilter(), g = c.createGain(), tone = c.createOscillator(), tg = c.createGain();
      bp.type = "bandpass"; bp.frequency.value = 3000; bp.Q.value = 1.2; g.gain.value = 0;
      tone.type = "sawtooth"; tone.frequency.value = 220; tg.gain.value = 0;
      const tl = c.createBiquadFilter(); tl.type = "lowpass"; tl.frequency.value = 900;
      s.connect(bp); bp.connect(g); g.connect(this.out); tone.connect(tl); tl.connect(tg); tg.connect(this.out); tone.start();
      this.srcs.push(tone);
      this.jet = { bp, g, tone, tg };
    }
    // rivals
    for (let k = 0; k < 3; k++) {
      const src = noise(0.2 + k * 0.5), bp = c.createBiquadFilter(), g = c.createGain(), pan = c.createStereoPanner();
      bp.type = "bandpass"; bp.frequency.value = 900; bp.Q.value = 2.2; g.gain.value = 0;
      src.connect(bp); bp.connect(g); g.connect(pan); pan.connect(this.out);
      this.rivals.push({ src, bp, g, pan, id: -1, lastD: 0 });
    }
    return true;
  }

  update(f: Flight, cam: THREE.Camera, dt: number, on: boolean, posOf: (p: Plane) => THREE.Vector3) {
    if (!on || this.paused) { this.fade(); return; }
    if (!this.ensure()) return;
    const c = this.ctx!, now = c.currentTime, me = f.me;
    if (c.state !== "running") return;
    this.out!.gain.setTargetAtTime(0.42, now, 0.25);
    const k = Math.max(0, Math.min(1.6, me.v / f.vc));
    const dive = Math.max(0, Math.min(1, (-me.th - 0.12) / 0.35)) * Math.min(1, k);
    const live = f.over === "fail" ? 0.25 : 1;
    this.wind!.bp.frequency.setTargetAtTime(280 + k * 520, now, 0.1);
    this.wind!.g.gain.setTargetAtTime(live * (0.12 + k * 0.16), now, 0.1);
    this.whistle!.bp.frequency.setTargetAtTime(1300 + k * 900 + dive * 600, now, 0.1);
    this.whistle!.g.gain.setTargetAtTime(live * dive * 0.12, now, 0.1);
    this.flutter!.lfo.frequency.setTargetAtTime(12 + k * 16, now, 0.1);
    this.flutter!.g.gain.setTargetAtTime(live * (0.012 + k * 0.02), now, 0.1);
    this.roar!.g.gain.setTargetAtTime(live * (me.inWind ? 0.34 : 0), now, me.inWind ? 0.08 : 0.3);
    this.roar!.lp.frequency.setTargetAtTime(me.inWind ? 420 : 200, now, 0.2);
    const b = me.boosting ? 1 : 0;
    this.jet!.g.gain.setTargetAtTime(live * b * 0.16, now, b ? 0.05 : 0.2);
    this.jet!.bp.frequency.setTargetAtTime(2200 + k * 1600, now, 0.1);
    this.jet!.tg.gain.setTargetAtTime(live * b * 0.025, now, 0.1);
    this.jet!.tone.frequency.setTargetAtTime(160 + k * 140, now, 0.2);
    // the nearest rivals
    const mp = posOf(me);
    const near: { p: Plane; d: number }[] = [];
    for (const p of f.planes) { if (p.me) continue; const d = posOf(p).distanceTo(mp); if (d < 60) near.push({ p, d }); }
    near.sort((a, b2) => a.d - b2.d);
    const e = cam.matrixWorld.elements, rx = e[0], ry = e[1], rz = e[2];
    for (let i = 0; i < this.rivals.length; i++) {
      const V = this.rivals[i], n = near[i];
      if (!n) { V.g.gain.setTargetAtTime(0, now, 0.25); V.id = -1; continue; }
      if (V.id !== n.p.i) { V.id = n.p.i; V.lastD = n.d; }
      const closing = dt > 0 ? -(n.d - V.lastD) / dt : 0;
      V.lastD = n.d;
      const dop = Math.max(0.7, Math.min(1.4, 1 + closing / 60));
      V.bp.frequency.setTargetAtTime(700 * dop * (1 + (n.p.i % 3) * 0.12), now, 0.06);
      const n01 = 1 - n.d / 60;
      V.g.gain.setTargetAtTime(n01 * n01 * 0.22, now, 0.08);
      const pp = posOf(n.p);
      const dx = pp.x - mp.x, dy = pp.y - mp.y, dz = pp.z - mp.z;
      V.pan.pan.setTargetAtTime(Math.max(-0.95, Math.min(0.95, ((dx * rx + dy * ry + dz * rz) / Math.max(1, n.d)) * Math.min(1, n.d / 5))), now, 0.06);
    }
  }
  private fade() {
    if (!this.ctx || !this.out) return;
    this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
  }
  pause(on: boolean) { this.paused = on; if (on) this.fade(); }
  dispose() {
    this.fade();
    const parts = [...this.srcs];
    const o = this.out;
    window.setTimeout(() => { for (const p of parts) { try { p.stop(); p.disconnect(); } catch { /* gone */ } } try { o?.disconnect(); } catch { /* gone */ } }, 300);
    this.srcs = []; this.rivals = []; this.ctx = null; this.out = null;
  }
}
