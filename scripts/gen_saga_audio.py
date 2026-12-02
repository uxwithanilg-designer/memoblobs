"""Pixel Snake Saga sound effects: original chiptune-style effects made from square, pulse, triangle and noise voices
(eat blips, the gulp, gem sparkle, coins, power-ups, the boost whoosh, KO crunch, the crash, respawn shimmer, the
stage-clear fanfare, the next-stage chime, boss roar / hit / explosion, ring dings, snakeling chirps, the lasso swirl,
meteor warnings and impacts, UI taps). The music is composed live in the browser (src/saga/music.ts), so there are no
music files.

usage: python scripts/gen_saga_audio.py [out=public/audio/arcade]   (needs numpy and ffmpeg)
  Files: sfx_saga_<name>.mp3
"""
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

SR = 44100
rng = np.random.default_rng(20261202)


def t_(d):
    return np.arange(int(SR * d)) / SR


def osc(freq, d, kind="square", duty=0.5):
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


def sweep(f0, f1, d, curve="exp"):
    k = np.linspace(0, 1, int(SR * d))
    return f0 * (f1 / f0) ** k if curve == "exp" else f0 + (f1 - f0) * k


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


def note(m, d, kind="square", duty=0.5, decay=0.12, vol=1.0, vib=0.0):
    f = 440 * 2 ** ((m - 69) / 12)
    if vib:
        f = f * (1 + vib * np.sin(2 * np.pi * 6 * t_(d)))
    return osc(f, d, kind, duty) * env(d, decay=decay) * vol


def echo(x, delay=0.11, fb=0.35, n=3):
    out = np.concatenate([x, np.zeros(int(SR * delay * n))])
    for k in range(1, n + 1):
        i = int(SR * delay * k)
        out[i: i + len(x)] += x * fb ** k
    return out


def fx():
    S = {}
    S["eat"] = osc(sweep(700, 1250, 0.06), 0.06, "square", 0.25) * env(0.06, decay=0.03) * 0.5
    S["eat_big"] = mix(osc(sweep(420, 180, 0.16), 0.16, "tri") * env(0.16, decay=0.08), at(0.2, note(88, 0.06, "square", 0.25, 0.03, 0.4), 0.1))
    S["gem"] = echo(mix(*[at(0.3, note(m, 0.08, "square", 0.25, 0.05, 0.45), i * 0.045) for i, m in enumerate([88, 92, 95, 100])]), 0.09, 0.3)
    S["coin"] = mix(note(83, 0.07, "square", 0.5, 0.2, 0.4), at(0.3, note(88, 0.22, "square", 0.5, 0.09, 0.4), 0.06))
    S["power"] = mix(osc(sweep(260, 1500, 0.32), 0.32, "square", 0.25) * env(0.32, decay=0.25) * 0.4,
                     at(0.5, echo(note(96, 0.1, "tri", 0.5, 0.06, 0.4), 0.07, 0.4), 0.28))
    nb = noise(0.42)
    S["boost"] = mix(highpass(lowpass(nb, 3500), 600) * np.linspace(0.2, 1, len(nb)) ** 1.5 * env(0.42, decay=0.3) * 0.8,
                     osc(sweep(60, 120, 0.42), 0.42, "tri") * env(0.42, decay=0.3) * 0.5)
    S["kill"] = mix(lowpass(noise(0.18), 2500) * env(0.18, decay=0.05) * 0.9, osc(sweep(300, 60, 0.18), 0.18, "square") * env(0.18, decay=0.07) * 0.5,
                    at(0.5, echo(note(91, 0.12, "square", 0.25, 0.07, 0.35), 0.08, 0.35), 0.12))
    d = 0.75
    S["die"] = mix(osc(sweep(820, 70, d), d, "square", 0.5) * (1 + 0.2 * np.sin(2 * np.pi * 18 * t_(d))) * env(d, decay=0.4) * 0.5,
                   lowpass(noise(0.3), 1800) * env(0.3, decay=0.1) * 0.6)
    S["respawn"] = echo(mix(*[at(0.5, note(m, 0.1, "tri", 0.5, 0.08, 0.5), i * 0.06) for i, m in enumerate([72, 76, 79, 84, 88])]), 0.1, 0.3)
    # the stage-clear fanfare: a quick climb, then a held major chord with a little shimmer
    fan = mix(*[at(1.6, note(m, 0.12, "square", 0.25, 0.1, 0.38), i * 0.09) for i, m in enumerate([72, 76, 79, 84, 79, 84])])
    chord = mix(*[at(1.6, note(m, 0.95, "square" if k == 0 else "tri", 0.25, 0.5, 0.3, vib=0.004), 0.56) for k, m in enumerate([84, 88, 91, 72])])
    S["clear"] = mix(fan, chord, at(1.6, echo(note(100, 0.08, "tri", 0.5, 0.05, 0.3), 0.08, 0.5, 4), 0.6))
    S["next"] = mix(highpass(noise(0.35), 1200) * np.linspace(0, 1, int(SR * 0.35)) ** 2 * env(0.35, decay=0.2) * 0.4,
                    at(0.9, note(79, 0.1, "square", 0.25, 0.08, 0.4), 0.3), at(0.9, note(84, 0.1, "square", 0.25, 0.08, 0.4), 0.4),
                    at(0.9, note(91, 0.35, "tri", 0.5, 0.2, 0.5, vib=0.006), 0.5))
    d = 1.3
    growl = osc(70 * (1 + 0.08 * np.sin(2 * np.pi * 9 * t_(d))), d, "saw")
    S["boss"] = mix(np.tanh(growl * 3) * env(d, a=0.08, decay=0.7) * 0.5, lowpass(noise(d), 700) * env(d, a=0.1, decay=0.5) * 0.7,
                    osc(sweep(140, 55, d), d, "square", 0.3) * env(d, decay=0.6) * 0.25)
    S["boss_hit"] = mix(lowpass(noise(0.3), 3000) * env(0.3, decay=0.08), osc(sweep(180, 50, 0.3), 0.3, "square") * env(0.3, decay=0.12) * 0.6,
                        at(0.4, note(96, 0.08, "square", 0.125, 0.05, 0.3), 0.02))
    d = 1.8
    bn = noise(d)
    S["boss_down"] = mix(lowpass(bn, 900) * env(d, decay=0.6) * 1.0, highpass(bn, 3000) * env(d, decay=0.15) * 0.4,
                         osc(sweep(200, 40, d), d, "square", 0.5) * env(d, decay=0.8) * 0.35,
                         at(d, mix(*[at(1.0, note(m, 0.12, "tri", 0.5, 0.1, 0.4), i * 0.1) for i, m in enumerate([84, 79, 76, 72])]), 0.6))
    S["ring"] = echo(mix(note(88, 0.16, "tri", 0.5, 0.12, 0.6), note(95, 0.16, "square", 0.25, 0.08, 0.25)), 0.08, 0.35)
    S["baby"] = mix(osc(sweep(1400, 2100, 0.05), 0.05, "square", 0.25) * env(0.05, decay=0.03) * 0.35,
                    at(0.15, osc(sweep(1500, 2300, 0.05), 0.05, "square", 0.25) * env(0.05, decay=0.03) * 0.35, 0.08))
    S["deliver"] = echo(mix(*[at(0.7, note(m, 0.11, "square", 0.25, 0.09, 0.4), i * 0.08) for i, m in enumerate([76, 81, 85, 88, 93])]), 0.09, 0.3)
    d = 0.6
    S["lasso"] = mix(osc(900 + 500 * np.sin(2 * np.pi * 3.5 * t_(d)) * np.linspace(1, 0.2, int(SR * d)), d, "tri") * env(d, decay=0.4) * 0.5,
                     at(0.8, echo(note(100, 0.07, "square", 0.25, 0.05, 0.3), 0.07, 0.4), 0.35))
    S["meteor_warn"] = mix(note(86, 0.08, "square", 0.5, 0.2, 0.3), at(0.25, note(86, 0.08, "square", 0.5, 0.2, 0.3), 0.14))
    S["meteor"] = mix(lowpass(noise(0.7), 1200) * env(0.7, decay=0.22) * 0.9, osc(sweep(160, 45, 0.5), 0.5, "square") * env(0.5, decay=0.2) * 0.4)
    S["warn"] = mix(note(81, 0.1, "square", 0.5, 0.3, 0.3), at(0.3, note(77, 0.12, "square", 0.5, 0.3, 0.3), 0.12))
    S["tap"] = osc(1900, 0.025, "square", 0.25) * env(0.025, decay=0.01) * 0.4
    S["select"] = mix(note(79, 0.07, "square", 0.25, 0.06, 0.4), at(0.25, note(86, 0.12, "square", 0.25, 0.08, 0.4), 0.06))
    S["crown"] = echo(mix(*[at(0.6, note(m, 0.14, "tri", 0.5, 0.12, 0.5), i * 0.1) for i, m in enumerate([79, 83, 86])]), 0.1, 0.35)
    S["restart"] = mix(*[at(0.8, note(m, 0.1, "square", 0.25, 0.08, 0.35), i * 0.09) for i, m in enumerate([76, 72, 67, 72, 79])])
    wn = noise(0.4)
    S["whoosh"] = highpass(lowpass(wn, 2600), 300) * np.sin(np.linspace(0, np.pi, len(wn))) ** 2 * 0.7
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
        mp3 = os.path.join(out, f"sfx_saga_{name}.mp3")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-ac", "1", "-ar", "44100", "-b:a", "96k", mp3], check=True)
    return mp3


if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "audio", "arcade")
    os.makedirs(out, exist_ok=True)
    for k, v in fx().items():
        print(write(k, v, out))
