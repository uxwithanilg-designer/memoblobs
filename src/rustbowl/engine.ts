// Rustbowl Derby — the engines, synthesised live. Your car is a big lumpy V8: a low saw and square pair through a
// waveshaper and a filter, pulsed by the cylinders firing (four beats per turn of the crank, a little uneven so it
// lopes), with gears — the revs climb, drop as it shifts up and climb again. Backing up whines in reverse, boosting
// opens a blower whine and a roar of exhaust, and tyres squeal when the car slides. The three closest rivals get
// their own engines, panned left and right round the camera and pitched by doppler — a car charging at you rises,
// one that misses drops away — so you can hear a rival lining you up before you see it.
import { audio } from "@/lib/audio";
import type * as THREE from "three";
import type { Car, Match } from "./derby";

interface Voice { o1: OscillatorNode; o2: OscillatorNode; lp: BiquadFilterNode; am: GainNode; lfo: OscillatorNode; lfoG: GainNode; g: GainNode; pan: StereoPannerNode }

export class RbEngine {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private shaper: WaveShaperNode | null = null;
  private me: (Voice & { sub: OscillatorNode; whine: OscillatorNode; wg: GainNode; sq: AudioBufferSourceNode; sqF: BiquadFilterNode; sqG: GainNode; ex: AudioBufferSourceNode; exF: BiquadFilterNode; exG: GainNode }) | null = null;
  private rivals: (Voice & { id: number; lastD: number })[] = [];
  private paused = false;
  private gear = 1; private shiftT = 0;

  private ensure(): boolean {
    if (this.ctx) return true;
    const c = audio.ensure();
    const dest = audio.sfxOut;
    if (!c || !dest) return false;
    this.ctx = c;
    this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(dest);
    // a soft clip for the V8 growl
    this.shaper = c.createWaveShaper();
    const curve = new Float32Array(512);
    for (let i = 0; i < 512; i++) { const x = i / 256 - 1; curve[i] = Math.tanh(x * 2.4) * 0.9; }
    this.shaper.curve = curve;
    const len = c.sampleRate;
    const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const voice = (f: number, toShaper: boolean): Voice => {
      const o1 = c.createOscillator(), o2 = c.createOscillator(), lp = c.createBiquadFilter(), am = c.createGain(), g = c.createGain(), pan = c.createStereoPanner();
      o1.type = "sawtooth"; o2.type = "square"; o1.frequency.value = f; o2.frequency.value = f * 0.5;
      lp.type = "lowpass"; lp.frequency.value = 400; lp.Q.value = 3;
      // the cylinders: an amplitude wobble at the firing rate
      const lfo = c.createOscillator(), lfoG = c.createGain();
      lfo.type = "square"; lfo.frequency.value = 30; lfoG.gain.value = 0.35;
      am.gain.value = 0.65;
      lfo.connect(lfoG); lfoG.connect(am.gain);
      g.gain.value = 0;
      const o2g = c.createGain(); o2g.gain.value = 0.6;
      o1.connect(lp); o2.connect(o2g); o2g.connect(lp); lp.connect(am);
      if (toShaper) { am.connect(this.shaper!); this.shaper!.connect(g); } else am.connect(g);
      g.connect(pan); pan.connect(this.out!);
      o1.start(); o2.start(); lfo.start();
      return { o1, o2, lp, am, lfo, lfoG, g, pan };
    };
    const v = voice(40, true);
    const sub = c.createOscillator(); sub.type = "sine"; sub.frequency.value = 20; const sg = c.createGain(); sg.gain.value = 0.5; sub.connect(sg); sg.connect(v.g); sub.start();
    // the blower whine (boost) and reverse gear whine
    const whine = c.createOscillator(), wg = c.createGain(); whine.type = "triangle"; whine.frequency.value = 900; wg.gain.value = 0; whine.connect(wg); wg.connect(v.pan); whine.start();
    // tyre squeal: band-passed noise, high and narrow
    const sq = c.createBufferSource(); sq.buffer = buf; sq.loop = true;
    const sqF = c.createBiquadFilter(); sqF.type = "bandpass"; sqF.frequency.value = 2200; sqF.Q.value = 9;
    const sqG = c.createGain(); sqG.gain.value = 0;
    sq.connect(sqF); sqF.connect(sqG); sqG.connect(v.pan); sq.start();
    // exhaust roar: low noise that opens with the throttle
    const ex = c.createBufferSource(); ex.buffer = buf; ex.loop = true; ex.loopStart = 0.31;
    const exF = c.createBiquadFilter(); exF.type = "lowpass"; exF.frequency.value = 300; exF.Q.value = 0.8;
    const exG = c.createGain(); exG.gain.value = 0;
    ex.connect(exF); exF.connect(exG); exG.connect(v.pan); ex.start();
    this.me = { ...v, sub, whine, wg, sq, sqF, sqG, ex, exF, exG };
    for (let k = 0; k < 3; k++) this.rivals.push({ ...voice(48, false), id: -1, lastD: 0 });
    return true;
  }

  /** revs from speed: four gears, each climbing from ~1800 to ~5600 rpm */
  private rpm(c: Car, me: boolean): number {
    const sp = Math.abs(c.vx * Math.sin(c.a) + c.vz * Math.cos(c.a));
    const top = Math.max(10, c.top * (c.boosting ? 1.38 : 1));
    const k = Math.min(1.05, sp / top);
    if (c.thr < 0) return 1500 + k * 9000;
    const edges = [0, 0.22, 0.45, 0.7, 1.05];
    let g = 1;
    while (g < 4 && k > edges[g]) g++;
    if (me && g !== this.gear) { if (g > this.gear) this.shiftT = 0.12; this.gear = g; }
    const lo = edges[g - 1], hi = edges[g];
    const inG = (k - lo) / (hi - lo);
    const idle = c.thr > 0.1 ? 1900 : 900;
    return Math.max(idle * (k < 0.03 ? 1 : 0), 1800 + inG * 3800) * (c.alive ? 1 : 0);
  }

  update(m: Match, cam: THREE.Camera, dt: number, on: boolean) {
    if (!on || this.paused) { this.fade(); return; }
    if (!this.ensure()) return;
    const c = this.ctx!, now = c.currentTime, me = m.me, M = this.me!;
    if (c.state !== "running") return;
    this.out!.gain.setTargetAtTime(0.32, now, 0.2);
    if (this.shiftT > 0) this.shiftT -= dt;
    const live = me.alive && !me.out ? 1 : 0;
    const rpm = this.rpm(me, true) * (this.shiftT > 0 ? 0.82 : 1);
    const fire = (rpm / 60) * 4; // V8: four firing pulses per turn
    const f = Math.max(22, fire);
    const thr = Math.max(0, me.thr), boost = me.boosting ? 1 : 0;
    M.o1.frequency.setTargetAtTime(f, now, 0.05); M.o2.frequency.setTargetAtTime(f * 0.5, now, 0.05);
    M.sub.frequency.setTargetAtTime(f * 0.25, now, 0.05);
    M.lfo.frequency.setTargetAtTime(f * 0.5 * (1 + Math.sin(now * 3) * 0.04), now, 0.05);
    M.lfoG.gain.setTargetAtTime(0.25 + (1 - thr) * 0.2, now, 0.1);
    M.lp.frequency.setTargetAtTime(260 + (rpm / 6000) * 1100 + thr * 400 + boost * 900, now, 0.06);
    M.g.gain.setTargetAtTime(live * (0.16 + thr * 0.08 + boost * 0.05), now, 0.06);
    M.wg.gain.setTargetAtTime(live * (boost * 0.035 + (me.thr < 0 ? 0.02 : 0)), now, 0.1);
    M.whine.frequency.setTargetAtTime(me.thr < 0 ? 500 + rpm * 0.12 : 1400 + rpm * 0.25, now, 0.1);
    const vf = me.vx * Math.sin(me.a) + me.vz * Math.cos(me.a), lat = Math.abs(me.vx * Math.cos(me.a) - me.vz * Math.sin(me.a));
    const slide = me.y < 0.3 && !me.air ? Math.max(0, Math.min(1, (lat - 3.5) / 8)) : 0;
    M.sqG.gain.setTargetAtTime(live * slide * 0.09 * (m.A.grip > 0.8 ? 1 : 0.4), now, 0.05);
    M.sqF.frequency.setTargetAtTime(1800 + Math.min(1200, Math.abs(vf) * 25), now, 0.1);
    M.exG.gain.setTargetAtTime(live * (0.03 + thr * 0.05 + boost * 0.1), now, 0.08);
    M.exF.frequency.setTargetAtTime(220 + thr * 300 + boost * 900, now, 0.08);
    // the three nearest rivals (within 70 m), panned round the camera
    const near: { r: Car; d: number }[] = [];
    for (const r of m.cars) {
      if (r.me || r.out || !r.alive) continue;
      const d = Math.hypot(r.x - me.x, r.z - me.z);
      if (d < 70) near.push({ r, d });
    }
    near.sort((a, b) => a.d - b.d);
    const e = cam.matrixWorld.elements, rx = e[0], rz = e[2];
    for (let i = 0; i < this.rivals.length; i++) {
      const V = this.rivals[i], n = near[i];
      if (!n) { V.g.gain.setTargetAtTime(0, now, 0.2); V.id = -1; continue; }
      const { r, d } = n;
      if (V.id !== r.i) { V.id = r.i; V.lastD = d; }
      const closing = dt > 0 ? -(d - V.lastD) / dt : 0;
      V.lastD = d;
      const dop = Math.max(0.8, Math.min(1.25, 1 + closing / 90));
      const rf = Math.max(22, (this.rpm(r, false) / 60) * 4) * dop * (r.boss ? 0.55 : 1 + (r.i % 3) * 0.06);
      V.o1.frequency.setTargetAtTime(rf, now, 0.06); V.o2.frequency.setTargetAtTime(rf * 0.5, now, 0.06);
      V.lfo.frequency.setTargetAtTime(rf * 0.5, now, 0.06);
      const n01 = 1 - d / 70;
      V.g.gain.setTargetAtTime(n01 * n01 * (r.boss ? 0.14 : 0.07) * (r.boosting ? 1.4 : 1), now, 0.1);
      V.lp.frequency.setTargetAtTime(300 + n01 * 1100 + (r.boosting ? 500 : 0), now, 0.1);
      const dx = r.x - me.x, dz = r.z - me.z;
      V.pan.pan.setTargetAtTime(Math.max(-0.95, Math.min(0.95, ((dx * rx + dz * rz) / Math.max(1, d)) * Math.min(1, d / 6))), now, 0.08);
    }
  }
  private fade() {
    if (!this.ctx || !this.out) return;
    this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
  }
  pause(on: boolean) { this.paused = on; if (on) this.fade(); }
  dispose() {
    this.fade();
    const parts: AudioScheduledSourceNode[] = [];
    if (this.me) parts.push(this.me.o1, this.me.o2, this.me.lfo, this.me.sub, this.me.whine, this.me.sq, this.me.ex);
    for (const v of this.rivals) parts.push(v.o1, v.o2, v.lfo);
    const o = this.out;
    window.setTimeout(() => { for (const p of parts) { try { p.stop(); p.disconnect(); } catch { /* gone */ } } try { o?.disconnect(); } catch { /* gone */ } }, 300);
    this.me = null; this.rivals = []; this.ctx = null; this.out = null;
  }
}
