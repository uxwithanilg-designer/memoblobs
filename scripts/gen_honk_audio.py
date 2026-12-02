"""Honk Out sound effects: original street sounds made from oscillators and filtered noise — car horns (a beep-beep,
a deep bus horn, a squeaky tuk-tuk meep), a police siren, engine revs and drive-offs, bumps, brake squeaks, passengers
hopping in, the full-car ding, coins, locks and keys, the sleepy-driver alarm, the jam honk chorus, crashes, the tow
winch, fanfares, the clock, UI taps and the quiet city around you (far-off honks, birds, crickets, a crowd, a bike
bell). The music is composed live in the browser (src/honk/music.ts), so there are no music files.

usage: python scripts/gen_honk_audio.py [out=public/audio/arcade]   (needs numpy and ffmpeg)
  Files: sfx_honk_<name>.mp3
"""
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

SR = 44100
rng = np.random.default_rng(20261205)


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


def horn(f, d, vib=0.0, cut=1600, kind="saw"):
    """a car horn: two notes a third apart, buzzy, filtered"""
    t = t_(d)
    fm = f * (1 + vib * np.sin(2 * np.pi * 6 * t))
    a = osc(fm, d, kind) + osc(fm * 1.26, d, kind) * 0.8
    return lowpass(a, cut) * env(d, a=0.01, release=0.04)


def beep(f, d, kind="sine"):
    return osc(f, d, kind) * env(d, a=0.003, decay=d * 0.5)


def fx():
    S = {}
    S["tap"] = mix(beep(1500, 0.04) * 0.6, lowpass(noise(0.015), 4000) * env(0.015, decay=0.004) * 0.5)
    S["honk"] = mix(horn(400, 0.13) * 0.8, at(0.4, horn(400, 0.16), 0.17))
    S["honk_bus"] = horn(175, 0.55, vib=0.004, cut=900) * 0.9
    S["honk_tiny"] = mix(horn(880, 0.08, cut=3000, kind="tri"), at(0.3, horn(900, 0.1, cut=3000, kind="tri"), 0.12))
    d = 0.8
    S["siren"] = lowpass(osc(760 + 190 * np.sign(np.sin(2 * np.pi * 2.5 * t_(d))), d, "tri"), 2400) * env(d, a=0.02, release=0.1) * 0.7
    d = 0.55
    f = sweep(55, 150, d)
    S["rev"] = mix(lowpass(osc(f, d, "saw") + osc(f * 2, d, "saw") * 0.5, 900) * env(d, a=0.03, release=0.15), lowpass(noise(d), 700) * env(d, a=0.02, release=0.2) * 0.25)
    S["bump"] = mix(osc(sweep(130, 55, 0.16), 0.16) * env(0.16, decay=0.05), lowpass(crunch(0.12, 1800, 200), 2200) * env(0.12, decay=0.03) * 0.8, at(0.3, beep(2600, 0.08) * 0.08, 0.02))
    S["angry"] = horn(300, 0.22, vib=0.02, cut=1200) * 0.8
    d = 0.32
    S["park"] = mix(osc(2300 + 120 * np.sin(2 * np.pi * 22 * t_(d)), d) * env(d, a=0.02, decay=0.12) * 0.25, at(0.45, osc(sweep(140, 70, 0.1), 0.1) * env(0.1, decay=0.03) * 0.5, 0.26))
    S["board"] = mix(osc(sweep(420, 980, 0.07), 0.07) * env(0.07, decay=0.03), at(0.12, beep(1400, 0.05) * 0.3, 0.04))
    S["full"] = echo(mix(mallet(84, 0.35, 0.7, 5.4), at(0.5, mallet(91, 0.4, 0.7, 5.4), 0.11)), 0.09, 0.3)
    d = 0.7
    S["leave"] = mix(lowpass(osc(sweep(80, 210, d), d, "saw"), 1000) * env(d, a=0.04, decay=0.4) * 0.7, lowpass(noise(d), 1200) * env(d, a=0.1, release=0.3) * 0.3)
    S["coin"] = mix(mallet(88, 0.22, 0.6, 5.0), at(0.32, mallet(95, 0.26, 0.6, 5.0), 0.06))
    S["unlock"] = mix(lowpass(noise(0.02), 5000) * env(0.02, decay=0.005), at(0.08, beep(2200, 0.03) * 0.5, 0.05), at(0.7, echo(mix(mallet(79, 0.3, 0.6, 5.0), at(0.4, mallet(86, 0.35, 0.6, 5.0), 0.08)), 0.08, 0.3), 0.1))
    S["wake"] = mix(*[at(0.6, mallet(96 + (i % 2) * 2, 0.08, 0.5, 3.0), i * 0.045) for i in range(10)], at(1.0, lowpass(osc(sweep(320, 200, 0.4), 0.4, "tri"), 900) * env(0.4, a=0.05, decay=0.2) * 0.5, 0.48))
    t = t_(0.35)
    clank = (np.sin(2 * np.pi * 610 * t) + 0.6 * np.sin(2 * np.pi * 1370 * t) + 0.4 * np.sin(2 * np.pi * 2290 * t)) * np.exp(-t / 0.06)
    S["locked"] = mix(clank * 0.6, lowpass(noise(0.03), 3000) * env(0.03, decay=0.008) * 0.6)
    S["nobay"] = mix(lowpass(osc(140, 0.14, "saw"), 900) * env(0.14, a=0.005, release=0.03), at(0.4, lowpass(osc(120, 0.18, "saw"), 900) * env(0.18, a=0.005, release=0.04), 0.18))
    d = 0.9
    S["jam"] = mix(horn(330, 0.3) * 0.5, at(d, horn(262, 0.35) * 0.5, 0.1), at(d, horn(196, 0.4, cut=1000) * 0.5, 0.22), at(d, lowpass(osc(sweep(260, 120, 0.5), 0.5, "saw"), 800) * env(0.5, a=0.02, decay=0.25) * 0.6, 0.38))
    d = 0.8
    t = t_(d)
    clang = (np.sin(2 * np.pi * 820 * t) + 0.5 * np.sin(2 * np.pi * 1930 * t)) * np.exp(-t / 0.15)
    S["crash"] = mix(lowpass(noise(d), 2500) * env(d, decay=0.15), crunch(0.4, 2600, 300) * env(0.4, decay=0.1) * 0.9, osc(sweep(110, 40, 0.3), 0.3) * env(0.3, decay=0.1), at(d, clang * 0.35, 0.05))
    S["tow"] = mix(*[at(0.8, lowpass(noise(0.02), 3000) * env(0.02, decay=0.006) * 0.7 + 0, i * 0.055) for i in range(12)], lowpass(osc(sweep(90, 160, 0.7), 0.7, "saw"), 600) * env(0.7, a=0.05, release=0.2) * 0.4)
    S["heart"] = mix(osc(620, 0.14, "tri") * env(0.14, decay=0.07), at(0.5, osc(sweep(440, 300, 0.3), 0.3, "tri") * env(0.3, decay=0.12), 0.13)) * 0.8
    S["lot"] = echo(mix(*[at(0.8, mallet(m, 0.35, 0.65, 5.0), i * 0.07) for i, m in enumerate([72, 76, 79, 84, 88])]), 0.1, 0.28)
    d = 1.6
    brass = lambda m, dd: lowpass(osc(440 * 2 ** ((m - 69) / 12), dd, "saw") + osc(440 * 2 ** ((m - 69) / 12) * 1.004, dd, "saw"), 2200) * env(dd, a=0.02, decay=dd * 0.6)
    S["clear"] = mix(at(d, brass(67, 0.18) * 0.35, 0), at(d, brass(72, 0.18) * 0.35, 0.16), at(d, brass(76, 0.18) * 0.35, 0.32), at(d, mix(brass(79, 0.8), brass(84, 0.8), brass(88, 0.8)) * 0.3, 0.48),
                     at(d, echo(mix(*[at(0.6, mallet(m, 0.3, 0.5, 6.0), i * 0.05) for i, m in enumerate([91, 95, 98, 103])]), 0.09, 0.3), 0.5), at(d, highpass(noise(0.9), 5000) * env(0.9, decay=0.3) * 0.25, 0.48))
    S["next"] = mix(lowpass(noise(0.45), 3000) * np.linspace(0, 1, int(SR * 0.45)) * env(0.45, release=0.1) * 0.4, at(0.8, mix(mallet(79, 0.3, 0.6), at(0.4, mallet(86, 0.35, 0.6), 0.1)), 0.35))
    S["combo"] = echo(mix(mallet(88, 0.2, 0.6, 5.0), at(0.3, mallet(95, 0.25, 0.6, 5.0), 0.06), at(0.4, mallet(100, 0.25, 0.5, 5.0), 0.12)), 0.07, 0.35)
    S["vip"] = echo(mix(*[at(0.6, mallet(m, 0.3, 0.5, 6.0), i * 0.05) for i, m in enumerate([96, 100, 103, 108])]), 0.09, 0.32)
    S["tick"] = mix(beep(1250, 0.035) * 0.8, beep(2500, 0.02) * 0.3)
    S["timeup"] = lowpass(osc(220, 0.7, "saw") + osc(223, 0.7, "saw"), 1200) * env(0.7, a=0.01, release=0.1) * 0.7
    d = 0.55
    bp = lowpass(highpass(noise(d), 600), 3500)
    S["whoosh"] = bp * np.sin(np.linspace(0, np.pi, int(SR * d))) ** 2 * 0.8
    S["start"] = mix(brass(72, 0.2) * 0.5, at(0.7, brass(79, 0.45) * 0.55, 0.22), at(0.7, mallet(91, 0.4, 0.4, 5.0), 0.22))
    trom = lambda f0, f1, dd: lowpass(osc(sweep(f0, f1, dd) * (1 + 0.02 * np.sin(2 * np.pi * 6 * t_(dd))), dd, "saw"), 1100) * env(dd, a=0.03, release=0.08)
    S["fail"] = mix(trom(392, 380, 0.3) * 0.6, at(1.6, trom(370, 358, 0.3) * 0.6, 0.32), at(1.6, trom(349, 338, 0.3) * 0.6, 0.64), at(1.6, trom(330, 300, 0.75) * 0.6, 0.96))
    S["select"] = mix(mallet(84, 0.2, 0.6, 5.0), at(0.3, mallet(91, 0.25, 0.6, 5.0), 0.06))
    S["restart"] = echo(mix(*[at(0.5, mallet(m, 0.22, 0.55), i * 0.05) for i, m in enumerate([72, 76, 79, 84])]), 0.08, 0.3)
    # the city around you (played quietly, panned wide)
    S["amb_honk"] = echo(lowpass(mix(horn(360, 0.18) * 0.6, at(0.5, horn(360, 0.22) * 0.6, 0.24)), 900), 0.16, 0.35, 3)
    d = 1.4
    S["amb_birds"] = mix(*[at(d, osc(sweep(2600 + k * 300, 4200 + k * 200, 0.07), 0.07) * env(0.07, decay=0.03) * 0.5, s) for k, s in enumerate([0.0, 0.09, 0.18, 0.6, 0.68, 1.1])])
    d = 1.6
    t = t_(d)
    S["amb_night"] = np.sin(2 * np.pi * 4400 * t) * (np.sin(2 * np.pi * 28 * t) > 0.2) * ((t % 0.5) < 0.24) * env(d, a=0.1, release=0.3) * 0.35
    d = 2.2
    t = t_(d)
    S["amb_crowd"] = lowpass(highpass(noise(d), 250), 1300) * (0.6 + 0.4 * np.sin(2 * np.pi * 1.7 * t) * np.sin(2 * np.pi * 0.6 * t)) * env(d, a=0.4, release=0.6) * 0.6
    S["amb_bell"] = mix(mallet(98, 0.3, 0.5, 2.7), at(0.7, mallet(98, 0.35, 0.5, 2.7), 0.16), at(0.7, mallet(101, 0.25, 0.3, 2.7), 0.02))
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
        mp3 = os.path.join(out, f"sfx_honk_{name}.mp3")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-ac", "1", "-ar", "44100", "-b:a", "96k", mp3], check=True)
    return mp3


if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "audio", "arcade")
    os.makedirs(out, exist_ok=True)
    for k, v in fx().items():
        print(write(k, v, out))
