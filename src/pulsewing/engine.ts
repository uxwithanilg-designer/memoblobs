// Pulsewing GP — the hover-jet engines, synthesised live. Your ship is a jet: a low turbine (two detuned saws and a
// sub through a filter) under a roaring band of air whose pitch and brightness climb with speed; a boost lights a high
// afterburner whine and a surge of roar, slipstreaming adds a soft rush, a barrel roll whooshes the air past. The three
// closest rivals get their own jets, panned left and right by where they are on the track and pitched by doppler — a
// ship coming up from behind rises, one you pass drops away — so you hear the pack around you before you see it.
import { audio } from "@/lib/audio";
import type { Race, Rider } from "./race";

interface Voice { o1: OscillatorNode; o2: OscillatorNode; lp: BiquadFilterNode; g: GainNode; pan: StereoPannerNode }

export class PwEngine {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private me: (Voice & { sub: OscillatorNode; whine: OscillatorNode; wg: GainNode; air: AudioBufferSourceNode; abp: BiquadFilterNode; ag: GainNode }) | null = null;
  private rivals: (Voice & { id: number; lastD: number; nz: AudioBufferSourceNode; ng: GainNode })[] = [];
  private paused = false;

  private ensure(): boolean {
    if (this.ctx) return true;
    const c = audio.ensure();
    const dest = audio.sfxOut;
    if (!c || !dest) return false;
    this.ctx = c;
    this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(dest);
    const len = c.sampleRate;
    const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const voice = (type: OscillatorType, f: number): Voice => {
      const o1 = c.createOscillator(), o2 = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain(), pan = c.createStereoPanner();
      o1.type = type; o2.type = type; o1.frequency.value = f; o2.frequency.value = f * 1.01;
      lp.type = "lowpass"; lp.frequency.value = 600; lp.Q.value = 2;
      g.gain.value = 0;
      o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(pan); pan.connect(this.out!);
      o1.start(); o2.start();
      return { o1, o2, lp, g, pan };
    };
    const v = voice("sawtooth", 60);
    const sub = c.createOscillator(); sub.type = "sine"; sub.frequency.value = 30; sub.connect(v.g); sub.start();
    const whine = c.createOscillator(), wg = c.createGain(); whine.type = "triangle"; whine.frequency.value = 1400; wg.gain.value = 0; whine.connect(wg); wg.connect(v.pan); whine.start();
    // the jet's roar: looped noise through a band-pass that rises with speed
    const air = c.createBufferSource(); air.buffer = buf; air.loop = true;
    const abp = c.createBiquadFilter(); abp.type = "bandpass"; abp.frequency.value = 700; abp.Q.value = 0.7;
    const ag = c.createGain(); ag.gain.value = 0;
    air.connect(abp); abp.connect(ag); ag.connect(v.pan); air.start();
    this.me = { ...v, sub, whine, wg, air, abp, ag };
    for (let k = 0; k < 3; k++) {
      const rv = voice("sawtooth", 70);
      const nz = c.createBufferSource(); nz.buffer = buf; nz.loop = true; nz.loopStart = (k * 0.3) % 0.9;
      const nb = c.createBiquadFilter(); nb.type = "bandpass"; nb.frequency.value = 1200; nb.Q.value = 1;
      const ng = c.createGain(); ng.gain.value = 0;
      nz.connect(nb); nb.connect(ng); ng.connect(rv.pan); nz.start();
      this.rivals.push({ ...rv, id: -1, lastD: 0, nz, ng });
    }
    return true;
  }

  update(race: Race, dt: number, on: boolean) {
    if (!on || this.paused) { this.fade(); return; }
    if (!this.ensure()) return;
    const c = this.ctx!, now = c.currentTime, me = race.me, M = this.me!;
    if (c.state !== "running") return;
    this.out!.gain.setTargetAtTime(0.3, now, 0.2);
    const k = Math.max(0, Math.min(1.5, me.v / Math.max(40, me.top)));
    const down = me.crash > 0 || me.out ? 0 : 1;
    const boost = me.burst > 0 ? 1 : 0, pad = me.pad > 0 || me.arch > 0 ? 1 : 0;
    const f = 48 + k * 60 + boost * 16 + pad * 8;
    M.o1.frequency.setTargetAtTime(f, now, 0.08); M.o2.frequency.setTargetAtTime(f * 1.013, now, 0.08);
    M.sub.frequency.setTargetAtTime(f / 2, now, 0.08);
    M.lp.frequency.setTargetAtTime(380 + k * 1300 + boost * 1600 + pad * 700, now, 0.1);
    M.g.gain.setTargetAtTime(down * (0.13 + k * 0.07), now, 0.08);
    M.wg.gain.setTargetAtTime(down * (boost * 0.05 + pad * 0.02), now, 0.12);
    M.whine.frequency.setTargetAtTime(1300 + k * 900 + boost * 900, now, 0.15);
    M.abp.frequency.setTargetAtTime(500 + k * 1500 + boost * 1200 + (me.roll > 0 ? 1500 : 0), now, 0.1);
    M.ag.gain.setTargetAtTime(down * (0.04 + k * 0.08 + boost * 0.07 + (me.slipping ? 0.05 : 0) + (me.roll > 0 ? 0.08 : 0)), now, 0.12);
    M.pan.pan.setTargetAtTime(Math.max(-0.3, Math.min(0.3, me.u * 0.035)), now, 0.1);
    // the three nearest rivals (within 80 m)
    const near: { r: Rider; d: number }[] = [];
    for (const r of race.riders) {
      if (r.me || r.out || r.done) continue;
      const d = r.s - me.s;
      if (Math.abs(d) < 80) near.push({ r, d });
    }
    near.sort((a, b) => Math.abs(a.d) - Math.abs(b.d));
    for (let i = 0; i < this.rivals.length; i++) {
      const V = this.rivals[i], n = near[i];
      if (!n) { V.g.gain.setTargetAtTime(0, now, 0.2); V.ng.gain.setTargetAtTime(0, now, 0.2); V.id = -1; continue; }
      const { r, d } = n;
      if (V.id !== r.i) { V.id = r.i; V.lastD = d; }
      const closing = dt > 0 ? -(Math.abs(d) - Math.abs(V.lastD)) / dt : 0;
      V.lastD = d;
      const dop = Math.max(0.78, Math.min(1.28, 1 + closing / 110));
      const rk = Math.min(1.4, r.v / Math.max(40, r.top));
      const rf = (54 + rk * 56 + (r.burst > 0 ? 14 : 0)) * dop * (1 + (r.i % 3) * 0.07);
      V.o1.frequency.setTargetAtTime(rf, now, 0.06); V.o2.frequency.setTargetAtTime(rf * 1.017, now, 0.06);
      const near01 = 1 - Math.abs(d) / 80, live = r.crash > 0 ? 0 : 1;
      V.g.gain.setTargetAtTime(live * near01 * near01 * 0.06, now, 0.1);
      V.ng.gain.setTargetAtTime(live * near01 * near01 * 0.05, now, 0.1);
      V.lp.frequency.setTargetAtTime(500 + near01 * 1500, now, 0.1);
      V.pan.pan.setTargetAtTime(Math.max(-0.95, Math.min(0.95, (r.u - me.u) * 0.2)), now, 0.08);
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
    for (const v of this.rivals) parts.push(v.o1, v.o2, v.nz);
    const o = this.out;
    window.setTimeout(() => { for (const p of parts) { try { p.stop(); p.disconnect(); } catch { /* gone */ } } try { o?.disconnect(); } catch { /* gone */ } }, 300);
    this.me = null; this.rivals = []; this.ctx = null; this.out = null;
  }
}
