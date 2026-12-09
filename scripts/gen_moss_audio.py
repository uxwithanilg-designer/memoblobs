"""Mossblade sound effects: original forest-adventure effects made from oscillators and filtered noise — jumps,
double jumps, wall kicks and landings, the seed blaster, the dash swish and blade hits (rising in pitch with the combo), spirit-lamp chimes, bomb
flowers, springs, golden seeds, sprite cages, checkpoints, hurts, the door, crushers, crumbling blocks, the four bosses
(roar, hits, stun, defeat, attacks), the gate, fanfares, the clock, UI taps and the forest around you (birds, wind,
crickets, a stream). The music is composed live in the browser (src/moss/music.ts), so there are no music files.

usage: python scripts/gen_moss_audio.py [out=public/audio/arcade]   (needs numpy and ffmpeg)
  Files: sfx_moss_<name>.mp3
"""
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

SR = 44100
rng = np.random.default_rng(20261208)


def t_(d):
    return np.arange(int(SR * d)) / SR


def osc(freq, d, kind="sine"):
    """freq: a number or an array (a sweep) of len(t_(d))"""
    n = int(SR * d)
    f = np.full(n, float(freq)) if np.isscalar(freq) else np.asarray(freq, dtype=float)[:n]
    ph = np.cumsum(f) / SR
    p = ph % 1.0
    if kind == "tri":
        return 4 * np.abs(p - 0.5) - 1
    if kind == "saw":
        return 2 * p - 1
    return np.sin(2 * np.pi * ph)


def sweep(f0, f1, d):
    k = np.linspace(0, 1, int(SR * d))
    return f0 * (f1 / f0) ** k


def env(d, a=0.005, decay=None, sustain=0.0, release=0.05):
    n = int(SR * d)
    e = np.ones(n)
    na = max(1, int(SR * a))
    e[:na] = np.linspace(0, 1, na)
    if decay:
        k = np.arange(n - na) / SR
        e[na:] = sustain + (1 - sustain) * np.exp(-k / decay)
    nr = min(n, int(SR * release))
    e[n - nr:] *= np.linspace(1, 0, nr)
    return e


def noise(d):
    return rng.uniform(-1, 1, int(SR * d))


def lowpass(x, cutoff):
    a = np.exp(-2 * np.pi * cutoff / SR)
    y = np.zeros_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc = (1 - a) * x[i] + a * acc
        y[i] = acc
    return y


def highpass(x, cutoff):
    return x - lowpass(x, cutoff)


def at(total, part, start):
    out = np.zeros(int(SR * total))
    i = int(SR * start)
    j = min(len(out), i + len(part))
    out[i:j] += part[: j - i]
    return out


def mix(*parts):
    n = max(len(p) for p in parts)
    out = np.zeros(n)
    for p in parts:
        out[: len(p)] += p
    return out


def echo(x, delay=0.11, fb=0.35, n=3):
    out = np.concatenate([x, np.zeros(int(SR * delay * n))])
    for k in range(1, n + 1):
        i = int(SR * delay * k)
        out[i: i + len(x)] += x * fb ** k
    return out


def mallet(m, d=0.5, vol=1.0, bright=4.0):
    """a marimba-like mallet: a sine with a quick high partial"""
    f = 440 * 2 ** ((m - 69) / 12)
    return (osc(f, d) * env(d, decay=d * 0.35) + osc(f * bright, d) * env(d, decay=0.025) * 0.3) * vol


def crunch(d, cut=1800, lo=300):
    g = noise(d) * (rng.uniform(0, 1, int(SR * d)) > 0.55)
    return highpass(lowpass(g, cut), lo)


def bubbles(n, d, f0=500, f1=1400, gap=0.04, vol=0.5):
    """a run of little rising bubble blips"""
    return mix(*[at(d, osc(sweep(f0 + i * 60, f1 + i * 90, 0.05), 0.05) * env(0.05, decay=0.02) * vol, i * gap) for i in range(n)])

def beep(f, d, kind="sine"):
    return osc(f, d, kind) * env(d, a=0.003, decay=d * 0.5)


def swish(d, f0, f1, vol=1.0):
    """a blade cutting air: band-limited noise swept in brightness"""
    n = noise(d)
    lo = lowpass(n, f1)
    hi = highpass(lo, f0)
    return hi * np.sin(np.linspace(0, np.pi, int(SR * d))) ** 1.5 * vol


def chime(ms, d=0.4, vol=0.6, gap=0.05, bright=5.0):
    return mix(*[at(d + gap * len(ms), mallet(m, d, vol, bright), i * gap) for i, m in enumerate(ms)])


def fx():
    S = {}
    S["jump"] = osc(sweep(260, 620, 0.12), 0.12, "tri") * env(0.12, decay=0.05) * 0.6
    S["airjump"] = mix(osc(sweep(420, 1100, 0.14), 0.14, "tri") * env(0.14, decay=0.06) * 0.5, swish(0.14, 1200, 7000, 0.4))
    S["gun"] = mix(osc(sweep(1400, 380, 0.07), 0.07, "square") * env(0.07, decay=0.02) * 0.35, lowpass(noise(0.05), 5000) * env(0.05, decay=0.012) * 0.5)
    S["pop"] = mix(osc(sweep(900, 300, 0.05), 0.05) * env(0.05, decay=0.015) * 0.5, lowpass(noise(0.03), 3000) * env(0.03, decay=0.008) * 0.4)
    S["heal"] = echo(chime([84, 88, 91, 96], 0.25, 0.5, 0.05), 0.08, 0.3)
    S["walljump"] = mix(osc(sweep(300, 760, 0.12), 0.12, "tri") * env(0.12, decay=0.05) * 0.5, lowpass(noise(0.04), 2500) * env(0.04, decay=0.01) * 0.4)
    S["land"] = mix(osc(sweep(120, 60, 0.09), 0.09) * env(0.09, decay=0.03), lowpass(noise(0.07), 900) * env(0.07, decay=0.02) * 0.5)
    S["dash"] = mix(swish(0.18, 900, 6000), osc(sweep(500, 1300, 0.1), 0.1, "tri") * env(0.1, decay=0.04) * 0.25)
    S["hit"] = mix(lowpass(noise(0.06), 4000) * env(0.06, decay=0.015), osc(sweep(900, 300, 0.08), 0.08, "saw") * env(0.08, decay=0.025) * 0.35, at(0.2, beep(1800, 0.06) * 0.2, 0.01))
    S["kill"] = mix(S["hit"], at(0.4, osc(sweep(600, 120, 0.25), 0.25, "tri") * env(0.25, decay=0.08) * 0.5, 0.03), at(0.4, lowpass(noise(0.2), 1800) * env(0.2, decay=0.06) * 0.4, 0.04))
    S["lamp"] = echo(mix(mallet(91, 0.3, 0.6, 6.0), at(0.3, mallet(98, 0.3, 0.4, 6.0), 0.04)), 0.08, 0.3)
    S["bomb"] = mix(lowpass(noise(0.5), 1800) * env(0.5, decay=0.12), osc(sweep(140, 40, 0.35), 0.35) * env(0.35, decay=0.12), crunch(0.25, 3000, 400) * env(0.25, decay=0.06) * 0.6)
    S["spring"] = osc(sweep(200, 900, 0.25) * (1 + 0.05 * np.sin(2 * np.pi * 30 * t_(0.25))), 0.25, "tri") * env(0.25, decay=0.12) * 0.6
    S["seed"] = chime([88, 95], 0.25, 0.6)
    S["cage"] = mix(lowpass(noise(0.05), 5000) * env(0.05, decay=0.01) * 0.6, at(0.9, echo(chime([84, 88, 91, 96], 0.3, 0.5), 0.09, 0.3), 0.06))
    S["flag"] = echo(chime([79, 84, 88], 0.3, 0.55, 0.07), 0.1, 0.3)
    S["hurt"] = mix(osc(sweep(520, 180, 0.25), 0.25, "saw") * env(0.25, decay=0.08) * 0.4, lowpass(noise(0.12), 2200) * env(0.12, decay=0.03) * 0.5)
    S["respawn"] = echo(mix(*[at(0.6, mallet(m, 0.25, 0.5), i * 0.05) for i, m in enumerate([72, 76, 79, 84])]), 0.09, 0.3)
    S["door"] = mix(lowpass(noise(0.8), 1200) * env(0.8, a=0.2, decay=0.4) * 0.3, echo(chime([76, 83, 88, 95], 0.5, 0.5, 0.09), 0.12, 0.35))
    S["locked"] = mix(osc(180, 0.12, "saw") * env(0.12, decay=0.05) * 0.4, at(0.3, osc(150, 0.14, "saw") * env(0.14, decay=0.06) * 0.4, 0.14))
    S["shoot"] = osc(sweep(900, 400, 0.1), 0.1, "square") * env(0.1, decay=0.03) * 0.3
    S["slam"] = mix(osc(sweep(90, 35, 0.35), 0.35) * env(0.35, decay=0.12), lowpass(noise(0.3), 700) * env(0.3, decay=0.08) * 0.7, crunch(0.15, 2000, 300) * env(0.15, decay=0.04) * 0.4)
    S["crumble"] = mix(crunch(0.3, 1600, 200) * env(0.3, decay=0.1), lowpass(noise(0.25), 600) * env(0.25, decay=0.08) * 0.4)
    d = 1.4
    S["boss"] = mix(osc(sweep(55, 45, d), d, "saw") * env(d, a=0.1, decay=0.6) * 0.5, lowpass(noise(d), 300) * env(d, a=0.2, decay=0.5) * 0.4, at(d, osc(sweep(220, 110, 0.8), 0.8, "saw") * env(0.8, a=0.05, decay=0.3) * 0.3, 0.3))
    S["boss_hit"] = mix(S["kill"] * 0.8, at(0.4, osc(sweep(200, 80, 0.2), 0.2, "square") * env(0.2, decay=0.06) * 0.3, 0.0))
    S["boss_stun"] = mix(*[at(0.7, beep(1200 + 200 * (i % 2), 0.08) * 0.4, i * 0.09) for i in range(6)])
    d = 1.6
    S["boss_down"] = mix(lowpass(noise(d), 1400) * env(d, decay=0.5) * 0.7, osc(sweep(160, 30, 1.0), 1.0) * env(1.0, decay=0.35), at(d, echo(chime([72, 76, 79, 84, 88], 0.4, 0.5, 0.08), 0.1, 0.3), 0.5))
    S["boss_attack"] = mix(swish(0.3, 300, 2500, 0.8), osc(sweep(150, 90, 0.3), 0.3, "saw") * env(0.3, decay=0.1) * 0.3)
    S["gate"] = mix(lowpass(noise(0.9), 500) * env(0.9, a=0.1, decay=0.4) * 0.6, osc(sweep(70, 50, 0.9), 0.9, "saw") * env(0.9, a=0.1, decay=0.4) * 0.3)
    S["combo"] = echo(chime([88, 92, 95, 100], 0.2, 0.5, 0.04), 0.07, 0.35)
    brass = lambda m, dd: lowpass(osc(440 * 2 ** ((m - 69) / 12), dd, "saw") + osc(440 * 2 ** ((m - 69) / 12) * 1.005, dd, "saw"), 2000) * env(dd, a=0.02, decay=dd * 0.6)
    d = 1.6
    S["clear"] = mix(at(d, brass(67, 0.16) * 0.35, 0), at(d, brass(72, 0.16) * 0.35, 0.14), at(d, brass(76, 0.16) * 0.35, 0.28), at(d, mix(brass(79, 0.8), brass(84, 0.8)) * 0.3, 0.42), at(d, echo(chime([91, 95, 98, 103], 0.3, 0.45, 0.05), 0.09, 0.3), 0.45))
    S["next"] = mix(swish(0.45, 400, 3500, 0.6), at(0.8, chime([79, 86], 0.35, 0.55, 0.1), 0.3))
    S["start"] = mix(brass(72, 0.18) * 0.5, at(0.8, brass(79, 0.45) * 0.55, 0.2), at(0.8, mallet(91, 0.4, 0.4), 0.2))
    trom = lambda f0, f1, dd: lowpass(osc(sweep(f0, f1, dd), dd, "saw"), 1000) * env(dd, a=0.03, release=0.08)
    S["fail"] = mix(trom(392, 380, 0.3) * 0.6, at(1.6, trom(349, 338, 0.3) * 0.6, 0.32), at(1.6, trom(330, 300, 0.75) * 0.6, 0.64))
    S["select"] = chime([84, 91], 0.25, 0.6, 0.06)
    S["tap"] = beep(1300, 0.04) * 0.6
    S["restart"] = echo(chime([72, 76, 79, 84], 0.22, 0.55), 0.08, 0.3)
    S["whoosh"] = swish(0.55, 300, 3000, 0.8)
    S["tick"] = mix(beep(1250, 0.035) * 0.8, beep(2500, 0.02) * 0.3)
    d = 1.6
    S["amb_birds"] = mix(*[at(d, osc(sweep(2400 + k * 350, 4000 + k * 200, 0.08), 0.08) * env(0.08, decay=0.03) * 0.5, s) for k, s in enumerate([0.0, 0.1, 0.2, 0.7, 0.8, 1.2, 1.3])])
    d = 2.4
    t = t_(d)
    S["amb_wind"] = lowpass(highpass(noise(d), 200), 900) * (0.5 + 0.5 * np.sin(2 * np.pi * 0.4 * t)) * env(d, a=0.6, release=0.8) * 0.7
    d = 1.8
    t = t_(d)
    S["amb_night"] = np.sin(2 * np.pi * 4300 * t) * (np.sin(2 * np.pi * 26 * t) > 0.25) * ((t % 0.55) < 0.25) * env(d, a=0.1, release=0.3) * 0.35
    d = 2.0
    S["amb_water"] = mix(*[at(d, osc(sweep(600 + i * 90, 1400 + i * 60, 0.05), 0.05) * env(0.05, decay=0.02) * 0.35, 0.12 * i + 0.05 * (i % 3)) for i in range(12)], lowpass(noise(d), 800) * env(d, a=0.4, release=0.5) * 0.25)
    return S


def write(name, x, out):
    x = np.asarray(x, dtype=float)
    peak = np.max(np.abs(x)) or 1.0
    x = x / peak * 0.89
    fade = min(len(x), int(SR * 0.01))
    x[-fade:] *= np.linspace(1, 0, fade)
    with tempfile.TemporaryDirectory() as tmp:
        wav = os.path.join(tmp, name + ".wav")
        with wave.open(wav, "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
            w.writeframes((x * 32767).astype("<i2").tobytes())
        mp3 = os.path.join(out, f"sfx_moss_{name}.mp3")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-ac", "1", "-ar", "44100", "-b:a", "96k", mp3], check=True)
    return mp3


if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "audio", "arcade")
    os.makedirs(out, exist_ok=True)
    for k, v in fx().items():
        print(write(k, v, out))
