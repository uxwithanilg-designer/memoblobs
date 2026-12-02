"""Chomp Reef sound effects: original underwater effects made from sine, triangle, filtered noise and mallet tones —
bubbly chomps and gulps, a size-up fanfare, the twelve special moves (dash whoosh, puff, ink squirt, zap, lure chime,
shell clunk, sonar ping, charge, whirlpool, golden shimmer, freeze, frenzy), pearls, clams, chests, coins, current
rings, baby fish chirps, the boss rumble, charge and crash, stings, mine blasts, hooks and UI taps. The music is
composed live in the browser (src/reef/music.ts), so there are no music files.

usage: python scripts/gen_reef_audio.py [out=public/audio/arcade]   (needs numpy and ffmpeg)
  Files: sfx_reef_<name>.mp3
"""
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

SR = 44100
rng = np.random.default_rng(20261204)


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


def fx():
    S = {}
    S["chomp"] = mix(osc(sweep(700, 220, 0.09), 0.09) * env(0.09, decay=0.03) * 0.8, lowpass(noise(0.05), 2200) * env(0.05, decay=0.01) * 0.4, at(0.2, bubbles(2, 0.12), 0.05))
    S["chomp_big"] = mix(osc(sweep(420, 90, 0.2), 0.2, "tri") * env(0.2, decay=0.07), lowpass(noise(0.12), 1600) * env(0.12, decay=0.03) * 0.6, at(0.4, bubbles(4, 0.25, 300, 900), 0.08))
    S["gulp"] = mix(osc(sweep(300, 120, 0.25), 0.25) * env(0.25, decay=0.1), at(0.4, bubbles(3, 0.2), 0.1))
    tune = [(72, 0), (76, 0.09), (79, 0.18), (84, 0.27), (88, 0.4)]
    S["levelup"] = mix(echo(mix(*[at(0.9, mallet(m, 0.4, 0.7, 5.0), t) for m, t in tune]), 0.1, 0.3), at(1.1, bubbles(10, 0.6, 400, 1600, 0.05, 0.35), 0.0))
    S["hurt"] = mix(osc(sweep(500, 140, 0.3), 0.3, "tri") * env(0.3, decay=0.1), lowpass(noise(0.2), 1800) * env(0.2, decay=0.05) * 0.6)
    d = 0.9
    S["die"] = mix(osc(sweep(620, 80, d), d, "tri") * (1 + 0.25 * np.sin(2 * np.pi * 9 * t_(d))) * env(d, decay=0.35) * 0.6, at(1.2, bubbles(12, 0.8, 300, 1100, 0.06, 0.4), 0.2))
    S["respawn"] = mix(echo(mix(*[at(0.6, mallet(m, 0.3, 0.6), i * 0.06) for i, m in enumerate([67, 72, 76, 79, 84])]), 0.1, 0.3), bubbles(6, 0.5, 600, 1600))
    S["pearl"] = echo(mix(*[at(0.5, mallet(m, 0.35, 0.6, 6.0), i * 0.05) for i, m in enumerate([91, 95, 98, 103])]), 0.1, 0.3)
    S["clam"] = mix(osc(sweep(180, 90, 0.18), 0.18, "tri") * env(0.18, decay=0.06), lowpass(noise(0.1), 900) * env(0.1, decay=0.04) * 0.5, at(0.5, bubbles(4, 0.3, 400, 1000), 0.12))
    creak = osc(200 + 80 * np.sin(2 * np.pi * 8 * t_(0.3)), 0.3, "saw")
    S["chest"] = mix(lowpass(creak, 1100) * env(0.3, decay=0.15) * 0.4, at(0.8, echo(mix(*[at(0.5, mallet(m, 0.3, 0.6, 5.0), i * 0.05) for i, m in enumerate([86, 90, 93, 98])]), 0.08, 0.3), 0.22))
    S["coin"] = mix(mallet(88, 0.22, 0.6, 5.0), at(0.32, mallet(95, 0.26, 0.6, 5.0), 0.06))
    S["ring"] = echo(mix(mallet(86, 0.4, 0.6, 6.0), at(0.5, mallet(93, 0.4, 0.5, 6.0), 0.06), bubbles(5, 0.3, 700, 1800, 0.03, 0.3)), 0.1, 0.35)
    S["reset"] = mix(*[at(0.8, mallet(m, 0.3, 0.6), i * 0.12) for i, m in enumerate([79, 74, 70, 67])])
    S["baby"] = mix(osc(sweep(1600, 2400, 0.07), 0.07) * env(0.07, decay=0.04) * 0.5, at(0.2, osc(sweep(1800, 2700, 0.06), 0.06) * env(0.06, decay=0.03) * 0.45, 0.09))
    S["deliver"] = mix(echo(mix(*[at(0.8, mallet(m, 0.3, 0.6), i * 0.08) for i, m in enumerate([76, 79, 84, 88, 91])]), 0.09, 0.3), at(0.9, bubbles(8, 0.5), 0.2))
    S["wave"] = mix(lowpass(noise(0.8), 500) * env(0.8, a=0.2, decay=0.4) * 0.9, mallet(62, 0.6, 0.6), at(0.8, mallet(62, 0.5, 0.5), 0.22))
    wn = noise(0.4)
    S["dash"] = mix(highpass(lowpass(wn, 3500), 500) * np.sin(np.linspace(0, np.pi, len(wn))) ** 2 * 0.7, bubbles(6, 0.4, 500, 1500, 0.04, 0.3))
    S["puff"] = mix(osc(sweep(120, 420, 0.35), 0.35, "tri") * env(0.35, decay=0.2) * 0.8, at(0.5, mallet(84, 0.2, 0.4), 0.3))
    S["ink"] = mix(lowpass(noise(0.5), 700) * env(0.5, a=0.02, decay=0.2), bubbles(8, 0.5, 200, 600, 0.04, 0.4))
    jit = np.full(int(SR * 0.4), 90.0) + rng.uniform(-60, 60, int(SR * 0.4)) * 4
    S["zap"] = mix(np.sign(np.sin(2 * np.pi * np.cumsum(jit) / SR)) * env(0.4, decay=0.15) * 0.35, highpass(noise(0.4), 3000) * env(0.4, decay=0.1) * 0.4)
    S["lure"] = echo(mix(mallet(96, 0.6, 0.6, 7.0), at(0.7, mallet(91, 0.5, 0.4, 7.0), 0.12)), 0.14, 0.4, 4)
    S["shell"] = mix(osc(sweep(260, 140, 0.12), 0.12, "tri") * env(0.12, decay=0.04), lowpass(noise(0.08), 1200) * env(0.08, decay=0.02) * 0.5)
    S["sonar"] = echo(osc(1400, 0.5) * env(0.5, decay=0.12) * 0.6, 0.2, 0.45, 4)
    S["charge"] = mix(highpass(lowpass(noise(0.5), 4000), 300) * np.linspace(1, 0.1, int(SR * 0.5)) * 0.7, osc(sweep(200, 800, 0.4), 0.4, "saw") * env(0.4, decay=0.2) * 0.25)
    d = 0.9
    S["whirl"] = mix(highpass(lowpass(noise(d), 1500), 200) * (0.6 + 0.4 * np.sin(2 * np.pi * 6 * t_(d))) * env(d, a=0.1, decay=0.5) * 0.8, osc(500 + 300 * np.sin(2 * np.pi * 3 * t_(d)), d) * env(d, decay=0.4) * 0.25)
    S["golden"] = echo(mix(*[at(0.8, mallet(m, 0.4, 0.5, 6.0), i * 0.05) for i, m in enumerate([84, 88, 91, 96, 100])]), 0.08, 0.35)
    S["freeze"] = mix(highpass(noise(0.6), 4000) * env(0.6, decay=0.2) * 0.5, echo(mallet(100, 0.4, 0.5, 6.0), 0.07, 0.4, 4))
    S["frenzy"] = mix(np.tanh(osc(sweep(90, 60, 0.5), 0.5, "saw") * 3) * env(0.5, decay=0.25) * 0.5, lowpass(noise(0.5), 900) * env(0.5, decay=0.2) * 0.6)
    d = 1.6
    growl = osc(60 + 12 * np.sin(2 * np.pi * 4 * t_(d)), d, "saw")
    S["boss"] = mix(np.tanh(lowpass(growl, 500) * 4) * env(d, a=0.2, decay=0.8) * 0.6, lowpass(noise(d), 300) * env(d, a=0.2, decay=0.7), at(d + 0.3, bubbles(14, 1.2, 150, 500, 0.07, 0.4), 0.1))
    S["boss_aim"] = mix(osc(220, 0.6, "tri") * (0.5 + 0.5 * np.sin(2 * np.pi * 12 * t_(0.6))) * env(0.6, a=0.1, decay=0.4) * 0.5, lowpass(noise(0.6), 400) * env(0.6, a=0.2, decay=0.3) * 0.5)
    wn = noise(0.7)
    S["boss_charge"] = mix(highpass(lowpass(wn, 2500), 150) * np.sin(np.linspace(0, np.pi, len(wn))) ** 1.5, osc(sweep(80, 160, 0.7), 0.7, "saw") * env(0.7, decay=0.4) * 0.3)
    S["boss_stun"] = mix(lowpass(noise(0.7), 1600) * env(0.7, decay=0.15), osc(sweep(160, 40, 0.5), 0.5) * env(0.5, decay=0.15) * 0.9, at(1.0, echo(mallet(91, 0.2, 0.4), 0.12, 0.5, 4), 0.3))
    S["boss_hit"] = mix(crunch(0.35, 3000, 150) * env(0.35, decay=0.08), osc(sweep(220, 50, 0.35), 0.35) * env(0.35, decay=0.12) * 0.9)
    d = 1.8
    S["boss_down"] = mix(lowpass(noise(d), 700) * env(d, decay=0.6) * 1.1, osc(sweep(120, 30, d), d) * env(d, decay=0.5) * 0.8, at(d + 0.4, bubbles(20, 1.6, 200, 900, 0.07, 0.4), 0.1))
    S["sting"] = mix(osc(sweep(1800, 900, 0.15), 0.15, "saw") * env(0.15, decay=0.05) * 0.35, highpass(noise(0.15), 2500) * env(0.15, decay=0.04) * 0.5)
    S["boom"] = mix(lowpass(noise(1.0), 600) * env(1.0, decay=0.3) * 1.2, osc(sweep(100, 30, 0.6), 0.6) * env(0.6, decay=0.2), at(1.3, bubbles(16, 1.0, 200, 800, 0.05, 0.4), 0.2))
    S["hook"] = mix(osc(sweep(900, 1600, 0.12), 0.12, "tri") * env(0.12, decay=0.05) * 0.5, at(0.6, lowpass(noise(0.3), 1000) * env(0.3, decay=0.1) * 0.5, 0.1))
    S["warn"] = mix(mallet(81, 0.12, 0.6), at(0.32, mallet(77, 0.14, 0.6), 0.14))
    tune = [(72, 0), (76, 0.12), (79, 0.24), (84, 0.36), (79, 0.52), (84, 0.62), (88, 0.74)]
    fan = mix(*[at(1.8, mallet(m, 0.5, 0.8), t) for m, t in tune])
    chord = at(1.8, mix(*[osc(440 * 2 ** ((m - 69) / 12), 1.0, "tri") * env(1.0, a=0.02, decay=0.5) * 0.25 for m in (72, 76, 79, 84)]), 0.74)
    S["clear"] = mix(fan, chord, at(1.8, bubbles(12, 0.8, 500, 1800, 0.05, 0.3), 0.7))
    S["next"] = mix(highpass(noise(0.4), 1500) * np.linspace(0, 1, int(SR * 0.4)) ** 2 * env(0.4, decay=0.25) * 0.35, at(0.9, mix(mallet(79, 0.4, 0.6), at(0.5, mallet(86, 0.4, 0.6), 0.08), at(0.6, mallet(91, 0.4, 0.6), 0.16)), 0.3))
    S["select"] = mix(mallet(79, 0.2, 0.6), at(0.3, mallet(86, 0.25, 0.6), 0.07), bubbles(3, 0.2))
    S["tap"] = mallet(96, 0.06, 0.5, 3.0)
    S["restart"] = mix(*[at(0.9, mallet(m, 0.3, 0.6), i * 0.09) for i, m in enumerate([76, 72, 67, 72, 79])])
    wn = noise(0.42)
    S["whoosh"] = highpass(lowpass(wn, 2600), 300) * np.sin(np.linspace(0, np.pi, len(wn))) ** 2 * 0.7
    S["combo"] = echo(mix(mallet(88, 0.2, 0.6, 5.0), at(0.3, mallet(95, 0.25, 0.6, 5.0), 0.06)), 0.07, 0.35)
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
        mp3 = os.path.join(out, f"sfx_reef_{name}.mp3")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-ac", "1", "-ar", "44100", "-b:a", "96k", mp3], check=True)
    return mp3


if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "audio", "arcade")
    os.makedirs(out, exist_ok=True)
    for k, v in fx().items():
        print(write(k, v, out))
