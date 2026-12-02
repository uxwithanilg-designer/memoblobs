"""Burrow Worms sound effects: original earthy effects made from sine, triangle, filtered noise and mallet tones —
soil crunches for digging, wet slurps for eating, glassy gem bells, a bubbly elixir gulp, whooshes and dirt bursts for
leaping out of the ground and diving back in, critter snatches, squishy knock-outs, a marimba stage-clear fanfare, a
deep earth-rumble boss roar, chest creaks, wormling squeaks, crystal beacon dings, rockfalls and UI taps. The music is
composed live in the browser (src/burrow/music.ts), so there are no music files.

usage: python scripts/gen_burrow_audio.py [out=public/audio/arcade]   (needs numpy and ffmpeg)
  Files: sfx_burrow_<name>.mp3
"""
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

SR = 44100
rng = np.random.default_rng(20261203)


def t_(d):
    return np.arange(int(SR * d)) / SR


def osc(freq, d, kind="sine", duty=0.5):
    """freq: a number or an array (a sweep) of len(t_(d))"""
    n = int(SR * d)
    f = np.full(n, float(freq)) if np.isscalar(freq) else np.asarray(freq, dtype=float)[:n]
    ph = np.cumsum(f) / SR
    p = ph % 1.0
    if kind == "square":
        return np.where(p < duty, 1.0, -1.0)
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
    """soil: a burst of grainy, filtered noise"""
    g = noise(d) * (rng.uniform(0, 1, int(SR * d)) > 0.55)
    return highpass(lowpass(g, cut), lo)


def fx():
    S = {}
    S["dig"] = mix(crunch(0.08, 2200, 250) * env(0.08, decay=0.03) * 0.9, osc(sweep(140, 70, 0.06), 0.06) * env(0.06, decay=0.02) * 0.5)
    d = 0.14
    S["eat"] = mix(osc(sweep(900, 380, d), d) * env(d, decay=0.05) * 0.7, lowpass(noise(d), 2500) * env(d, decay=0.02) * 0.25)
    d = 0.26
    S["eat_big"] = mix(osc(sweep(620, 160, d), d, "tri") * env(d, decay=0.1) * 0.8, at(d + 0.1, mallet(84, 0.18, 0.5), 0.1), lowpass(noise(d), 1500) * env(d, decay=0.05) * 0.3)
    S["gem"] = echo(mix(*[at(0.5, mallet(m, 0.35, 0.6, 6.0), i * 0.05) for i, m in enumerate([88, 91, 95, 100])]), 0.1, 0.3)
    S["coin"] = mix(mallet(86, 0.25, 0.6, 5.0), at(0.35, mallet(93, 0.3, 0.6, 5.0), 0.06))
    d = 0.5
    bub = sum(at(d, osc(sweep(300 + i * 90, 900 + i * 120, 0.06), 0.06) * env(0.06, decay=0.02), i * 0.05) for i in range(6))
    S["elixir"] = mix(bub * 0.5, at(d + 0.3, echo(mix(*[at(0.5, mallet(m, 0.25, 0.5, 6.0), i * 0.06) for i, m in enumerate([84, 88, 91, 96])]), 0.08, 0.3), 0.25))
    d = 0.45
    wn = noise(d)
    S["breach"] = mix(highpass(lowpass(wn, 3200), 400) * np.sin(np.linspace(0, np.pi, len(wn))) ** 2 * 0.6, crunch(0.2, 1500, 200) * env(0.2, decay=0.07) * 0.9)
    d = 0.8
    wn = noise(d)
    S["breach_big"] = mix(highpass(lowpass(wn, 4200), 300) * np.sin(np.linspace(0, np.pi, len(wn))) ** 1.5 * 0.7, crunch(0.3, 1600, 150) * env(0.3, decay=0.1),
                          osc(sweep(180, 720, 0.5), 0.5) * env(0.5, decay=0.3) * 0.45)
    S["dive"] = mix(osc(sweep(220, 55, 0.25), 0.25) * env(0.25, decay=0.08) * 0.9, crunch(0.25, 1400, 150) * env(0.25, decay=0.06) * 0.9)
    S["snatch"] = mix(lowpass(noise(0.08), 3000) * env(0.08, decay=0.02) * 0.6, at(0.4, osc(sweep(1200, 2400, 0.12), 0.12) * env(0.12, decay=0.06) * 0.5, 0.05), at(0.4, mallet(96, 0.25, 0.4, 5.0), 0.1))
    S["kill"] = mix(crunch(0.22, 2800, 200) * env(0.22, decay=0.06), osc(sweep(360, 70, 0.25), 0.25, "tri") * env(0.25, decay=0.08) * 0.7, at(0.5, mallet(79, 0.3, 0.4), 0.12))
    d = 0.9
    S["die"] = mix(osc(sweep(700, 90, d), d, "tri") * (1 + 0.25 * np.sin(2 * np.pi * 14 * t_(d))) * env(d, decay=0.35) * 0.6, at(1.0, crunch(0.3, 1200, 120) * env(0.3, decay=0.1) * 0.9, 0.35))
    S["respawn"] = echo(mix(*[at(0.6, mallet(m, 0.3, 0.6), i * 0.06) for i, m in enumerate([67, 72, 76, 79, 84])]), 0.1, 0.3)
    tune = [(72, 0), (76, 0.12), (79, 0.24), (84, 0.36), (79, 0.52), (84, 0.62), (88, 0.74)]
    fan = mix(*[at(1.8, mallet(m, 0.5, 0.8), t) for m, t in tune])
    chord = at(1.8, mix(*[osc(440 * 2 ** ((m - 69) / 12), 1.0, "tri") * env(1.0, a=0.02, decay=0.5) * 0.25 for m in (72, 76, 79, 84)]), 0.74)
    S["clear"] = mix(fan, chord, at(1.8, crunch(0.2, 3000, 800) * env(0.2, decay=0.05) * 0.2, 0.74))
    S["next"] = mix(highpass(noise(0.4), 1500) * np.linspace(0, 1, int(SR * 0.4)) ** 2 * env(0.4, decay=0.25) * 0.35, at(0.9, mix(mallet(79, 0.4, 0.6), at(0.5, mallet(86, 0.4, 0.6), 0.08), at(0.6, mallet(91, 0.4, 0.6), 0.16)), 0.3))
    d = 1.6
    growl = osc(70 + 14 * np.sin(2 * np.pi * 5 * t_(d)), d, "saw")
    S["boss"] = mix(np.tanh(lowpass(growl, 600) * 4) * env(d, a=0.15, decay=0.8) * 0.6, lowpass(noise(d), 400) * env(d, a=0.2, decay=0.7), crunch(d, 900, 60) * env(d, a=0.1, decay=0.6) * 0.6)
    S["boss_hit"] = mix(crunch(0.35, 3200, 150) * env(0.35, decay=0.08), osc(sweep(200, 45, 0.35), 0.35) * env(0.35, decay=0.12) * 0.9)
    d = 1.8
    bn = noise(d)
    S["boss_down"] = mix(lowpass(bn, 700) * env(d, decay=0.6) * 1.1, crunch(d, 2400, 300) * env(d, decay=0.25) * 0.6, osc(sweep(120, 30, d), d) * env(d, decay=0.5) * 0.8)
    d = 0.7
    creak = osc(220 + 90 * np.sin(2 * np.pi * 9 * t_(0.3)), 0.3, "saw")
    S["chest"] = mix(lowpass(creak, 1200) * env(0.3, decay=0.15) * 0.4, at(d, echo(mix(*[at(0.5, mallet(m, 0.3, 0.6, 5.0), i * 0.05) for i, m in enumerate([86, 90, 93, 98])]), 0.08, 0.3), 0.22))
    S["baby"] = mix(osc(sweep(1500, 2300, 0.07), 0.07) * env(0.07, decay=0.04) * 0.5, at(0.2, osc(sweep(1700, 2600, 0.06), 0.06) * env(0.06, decay=0.03) * 0.45, 0.09))
    S["deliver"] = echo(mix(*[at(0.8, mallet(m, 0.3, 0.6), i * 0.08) for i, m in enumerate([76, 79, 84, 88, 91])]), 0.09, 0.3)
    S["beacon"] = echo(mix(mallet(91, 0.8, 0.7, 6.0), at(0.8, mallet(98, 0.6, 0.4, 6.0), 0.05)), 0.12, 0.35)
    S["reset"] = mix(*[at(0.8, mallet(m, 0.3, 0.6), i * 0.12) for i, m in enumerate([79, 74, 70, 67])])
    S["crown"] = echo(mix(*[at(0.7, osc(440 * 2 ** ((m - 69) / 12), 0.3, "saw") * env(0.3, decay=0.2) * 0.2 + mallet(m, 0.3, 0.5), i * 0.1) for i, m in enumerate([72, 76, 79, 84])]), 0.1, 0.3)
    S["warn"] = mix(mallet(81, 0.12, 0.6), at(0.32, mallet(77, 0.14, 0.6), 0.14))
    d = 1.0
    S["rumble"] = lowpass(noise(d), 260) * env(d, a=0.2, decay=0.5) * 1.2
    S["rockfall"] = mix(crunch(0.6, 2600, 120) * env(0.6, decay=0.15), osc(sweep(140, 40, 0.4), 0.4) * env(0.4, decay=0.12) * 0.8)
    S["tap"] = mallet(96, 0.06, 0.5, 3.0)
    S["select"] = mix(mallet(79, 0.2, 0.6), at(0.3, mallet(86, 0.25, 0.6), 0.07))
    S["restart"] = mix(*[at(0.9, mallet(m, 0.3, 0.6), i * 0.09) for i, m in enumerate([76, 72, 67, 72, 79])])
    wn = noise(0.42)
    S["whoosh"] = highpass(lowpass(wn, 2600), 300) * np.sin(np.linspace(0, np.pi, len(wn))) ** 2 * 0.7
    S["bonk"] = mix(osc(sweep(260, 120, 0.1), 0.1) * env(0.1, decay=0.03) * 0.8, crunch(0.06, 1500, 300) * env(0.06, decay=0.02) * 0.5)
    wn = noise(0.35)
    S["boost"] = mix(highpass(lowpass(wn, 3600), 700) * np.linspace(0.2, 1, len(wn)) ** 1.5 * env(0.35, decay=0.25) * 0.7, osc(sweep(300, 900, 0.3), 0.3) * env(0.3, decay=0.15) * 0.25)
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
        mp3 = os.path.join(out, f"sfx_burrow_{name}.mp3")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-ac", "1", "-ar", "44100", "-b:a", "96k", mp3], check=True)
    return mp3


if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "audio", "arcade")
    os.makedirs(out, exist_ok=True)
    for k, v in fx().items():
        print(write(k, v, out))
