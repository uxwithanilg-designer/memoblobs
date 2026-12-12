// Codefall Racer — the light-bike engines, synthesised live. Your bike is a low electric hum (two detuned saws and a
// sub through a filter) whose pitch and brightness climb with your speed; OVERCLOCK adds a high turbine whine, a
// boost pad a quick surge, drafting a soft airy rush. The three closest rivals get their own engines, panned left and
// right by where they are on the road and pitched by doppler — a bike coming up from behind rises, one you pass drops
// away — so you can hear the pack around you before you see it.
import { audio } from "@/lib/audio";
import type { Race, Rider } from "./race";

interface Voice { o1: OscillatorNode; o2: OscillatorNode; lp: BiquadFilterNode; g: GainNode; pan: StereoPannerNode }

export class CfEngine {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private me: (Voice & { sub: OscillatorNode; whine: OscillatorNode; wg: GainNode; air: AudioBufferSourceNode; ag: GainNode }) | null = null;
  private rivals: (Voice & { id: number; lastD: number })[] = [];
  private paused = false;

  private ensure(): boolean {
    if (this.ctx) return true;
    const c = audio.ensure();
    const dest = audio.sfxOut;
    if (!c || !dest) return false;
    this.ctx = c;
    this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(dest);
    const voice = (type: OscillatorType, f: number): Voice => {
      const o1 = c.createOscillator(), o2 = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain(), pan = c.createStereoPanner();
      o1.type = type; o2.type = type; o1.frequency.value = f; o2.frequency.value = f * 1.01;
      lp.type = "lowpass"; lp.frequency.value = 600; lp.Q.value = 3;
      g.gain.value = 0;
      o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(pan); pan.connect(this.out!);
      o1.start(); o2.start();
      return { o1, o2, lp, g, pan };
    };
    const v = voice("sawtooth", 50);
    const sub = c.createOscillator(); sub.type = "sine"; sub.frequency.value = 25; sub.connect(v.g); sub.start();
    const whine = c.createOscillator(), wg = c.createGain(); whine.type = "triangle"; whine.frequency.value = 900; wg.gain.value = 0; whine.connect(wg); wg.connect(v.pan); whine.start();
    // the air rush: looped noise through a band-pass
    const len = c.sampleRate;
    const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const air = c.createBufferSource(); air.buffer = buf; air.loop = true;
    const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1800; bp.Q.value = 0.6;
    const ag = c.createGain(); ag.gain.value = 0;
    air.connect(bp); bp.connect(ag); ag.connect(this.out); air.start();
    this.me = { ...v, sub, whine, wg, air, ag };
    for (let k = 0; k < 3; k++) this.rivals.push({ ...voice("square", 60), id: -1, lastD: 0 });
    return true;
  }

  update(race: Race, dt: number, on: boolean) {
    if (!on || this.paused) { this.fade(); return; }
    if (!this.ensure()) return;
    const c = this.ctx!, now = c.currentTime, me = race.me, M = this.me!;
    if (c.state !== "running") return;
    this.out!.gain.setTargetAtTime(0.3, now, 0.2);
    // your bike
    const k = Math.max(0, Math.min(1.4, me.v / Math.max(30, me.top)));
    const down = me.crash > 0 || me.out ? 0 : 1;
    const f = 42 + k * 70 + me.oc * 14 + me.pad * 10;
    M.o1.frequency.setTargetAtTime(f, now, 0.08); M.o2.frequency.setTargetAtTime(f * 1.012, now, 0.08);
    M.sub.frequency.setTargetAtTime(f / 2, now, 0.08);
    M.lp.frequency.setTargetAtTime(420 + k * 1500 + me.oc * 1400 + me.pad * 900, now, 0.1);
    M.g.gain.setTargetAtTime(down * (0.16 + k * 0.08), now, 0.08);
    M.wg.gain.setTargetAtTime(down * me.oc * 0.05, now, 0.12);
    M.whine.frequency.setTargetAtTime(900 + k * 900 + me.oc * 600, now, 0.15);
    M.ag.gain.setTargetAtTime(down * (k * 0.05 + (me.drafting ? 0.08 : 0) + me.oc * 0.04), now, 0.15);
    M.pan.pan.setTargetAtTime(Math.max(-0.3, Math.min(0.3, me.u * 0.04)), now, 0.1);
    // the three nearest rivals (within 70 m)
    const near: { r: Rider; d: number }[] = [];
    for (const r of race.riders) {
      if (r.me || r.out || r.done) continue;
      const d = r.s - me.s;
      if (Math.abs(d) < 70) near.push({ r, d });
    }
    near.sort((a, b) => Math.abs(a.d) - Math.abs(b.d));
    for (let i = 0; i < this.rivals.length; i++) {
      const V = this.rivals[i], n = near[i];
      if (!n) { V.g.gain.setTargetAtTime(0, now, 0.2); V.id = -1; continue; }
      const { r, d } = n;
      if (V.id !== r.i) { V.id = r.i; V.lastD = d; }
      // closing speed → doppler (positive when coming closer)
      const closing = dt > 0 ? -(Math.abs(d) - Math.abs(V.lastD)) / dt : 0;
      V.lastD = d;
      const dop = Math.max(0.8, Math.min(1.25, 1 + closing / 120));
      const rf = (48 + Math.min(1.3, r.v / Math.max(30, r.top)) * 64 + r.oc * 12) * dop * (1 + (r.i % 3) * 0.06);
      V.o1.frequency.setTargetAtTime(rf, now, 0.06); V.o2.frequency.setTargetAtTime(rf * 1.015, now, 0.06);
      const near01 = 1 - Math.abs(d) / 70;
      V.g.gain.setTargetAtTime((r.crash > 0 ? 0 : 1) * near01 * near01 * 0.07, now, 0.1);
      V.lp.frequency.setTargetAtTime(500 + near01 * 1600, now, 0.1);
      // left/right from the lane gap
      V.pan.pan.setTargetAtTime(Math.max(-0.95, Math.min(0.95, (r.u - me.u) * 0.22)), now, 0.08);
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
    if (this.me) parts.push(this.me.o1, this.me.o2, this.me.sub, this.me.whine, this.me.air);
    for (const v of this.rivals) parts.push(v.o1, v.o2);
    const o = this.out;
    window.setTimeout(() => { for (const p of parts) { try { p.stop(); p.disconnect(); } catch { /* gone */ } } try { o?.disconnect(); } catch { /* gone */ } }, 300);
    this.me = null; this.rivals = []; this.ctx = null; this.out = null;
  }
}
