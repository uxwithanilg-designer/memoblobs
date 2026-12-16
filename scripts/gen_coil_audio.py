"""Coilfeast sound effects: glossy, cartoon-bright effects made from sine, triangle, saw and noise voices — munches,
chomps and pops for food, a golden-dish shimmer, coin pings, the heart bloop, power-up sparkles, the boost whoosh,
the takedown hit, rival pops, the crash, respawn shimmer, the stage-clear fanfare, the next-stage riser, boss braams,
hits and the boss explosion, fork alarms and clangs, the zone horn, plate chimes, the sneeze, speed pads, grill
sizzle, shield clinks, countdown beeps and the cinematic risers and impacts the camera moves land on. The music is
composed live in the browser (src/coil/music.ts), so there are no music files.

usage: python scripts/gen_coil_audio.py [out=public/audio/arcade]   (needs numpy and ffmpeg)
  Files: sfx_coil_<name>.mp3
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


def bell(m, d, vol=0.5, decay=0.25):
    f = 440 * 2 ** ((m - 69) / 12)
    return (osc(f, d, "sine") + 0.35 * osc(f * 2.76, d, "sine") * env(d, decay=decay * 0.4) + 0.2 * osc(f * 5.4, d, "sine") * env(d, decay=decay * 0.2)) * env(d, decay=decay) * vol


def pop(f0, f1, d, vol=0.5):
    return osc(sweep(f0, f1, d), d, "sine") * env(d, a=0.002, decay=d * 0.4) * vol


def fx():
    S = {}
    S["eat"] = mix(pop(380, 900, 0.07, 0.6), highpass(noise(0.03), 2500) * env(0.03, decay=0.01) * 0.25)
    crunch = mix(*[at(0.24, highpass(lowpass(noise(0.05), 4500), 900) * env(0.05, decay=0.015) * 0.7, k * 0.065) for k in range(3)])
    S["eat_big"] = mix(crunch, at(0.34, osc(sweep(260, 120, 0.14), 0.14, "sine") * env(0.14, decay=0.07) * 0.7, 0.18))
    S["golden"] = echo(mix(*[at(0.9, bell(m, 0.4, 0.45), i * 0.06) for i, m in enumerate([84, 88, 91, 96, 100])],
                            at(0.9, highpass(noise(0.6), 6000) * env(0.6, decay=0.25) * 0.2, 0.05)), 0.09, 0.3)
    S["coin"] = mix(bell(88, 0.12, 0.45, 0.08), at(0.4, bell(95, 0.3, 0.5, 0.14), 0.06))
    S["heart"] = mix(pop(300, 520, 0.12, 0.5), *[at(0.8, note(m, 0.5, "tri", 0.5, 0.3, 0.32, vib=0.005), 0.08 + i * 0.05) for i, m in enumerate([72, 76, 79, 84])])
    S["power"] = mix(osc(sweep(300, 1800, 0.35), 0.35, "tri") * env(0.35, decay=0.3) * 0.4,
                     at(0.7, echo(mix(bell(96, 0.2, 0.4), at(0.3, bell(100, 0.2, 0.35), 0.06)), 0.07, 0.4), 0.28))
    nb = noise(0.5)
    S["boost"] = mix(highpass(lowpass(nb, 3800), 500) * np.linspace(0.15, 1, len(nb)) ** 1.6 * env(0.5, decay=0.35) * 0.8,
                     osc(sweep(90, 220, 0.5), 0.5, "saw") * env(0.5, decay=0.3) * 0.12)
    S["takedown"] = mix(osc(sweep(130, 40, 0.4), 0.4, "sine") * env(0.4, decay=0.16) * 1.0,
                        lowpass(noise(0.2), 3200) * env(0.2, decay=0.05) * 0.8,
                        at(0.8, echo(mix(bell(91, 0.25, 0.4), at(0.3, bell(96, 0.3, 0.4), 0.07)), 0.08, 0.35), 0.1))
    S["pop"] = mix(*[at(0.3, pop(500 + 300 * k, 1400 + 200 * k, 0.05, 0.4), k * 0.05) for k in range(4)])
    d = 0.8
    S["crash"] = mix(osc(sweep(160, 45, 0.35), 0.35, "sine") * env(0.35, decay=0.14) * 1.0, lowpass(noise(0.25), 1600) * env(0.25, decay=0.07) * 0.7,
                     at(d, osc(sweep(700, 160, 0.45), 0.45, "tri") * (1 + 0.3 * np.sin(2 * np.pi * 14 * t_(0.45))) * env(0.45, decay=0.25) * 0.4, 0.15))
    S["respawn"] = echo(mix(*[at(0.6, note(m, 0.14, "tri", 0.5, 0.1, 0.45), i * 0.06) for i, m in enumerate([72, 76, 79, 84, 88])]), 0.1, 0.3)
    fan = mix(*[at(2.0, note(m, 0.14, "saw", 0.5, 0.1, 0.22) + note(m, 0.14, "tri", 0.5, 0.1, 0.3), i * 0.1) for i, m in enumerate([67, 72, 76, 79, 76, 79])])
    chord = mix(*[at(2.0, lowpass(note(m, 1.1, "saw", 0.5, 0.6, 0.2, vib=0.004), 3000) + note(m, 1.1, "tri", 0.5, 0.6, 0.2), 0.62) for m in [72, 76, 79, 84]])
    cym = at(2.0, highpass(noise(1.3), 5000) * env(1.3, a=0.02, decay=0.5) * 0.25, 0.62)
    S["clear"] = mix(fan, chord, cym, at(2.0, echo(bell(100, 0.2, 0.3), 0.08, 0.5, 4), 0.7))
    rn = noise(0.7)
    S["next"] = mix(highpass(rn, 1500) * np.linspace(0, 1, len(rn)) ** 2.2 * 0.45, osc(sweep(200, 900, 0.7), 0.7, "saw") * np.linspace(0, 1, int(SR * 0.7)) ** 2 * 0.08,
                    at(1.4, mix(bell(84, 0.5, 0.5), bell(91, 0.6, 0.4), at(0.7, bell(96, 0.6, 0.4), 0.08)), 0.68))
    d = 1.6
    braam = mix(*[lowpass(osc(f * (1 + 0.004 * np.sin(2 * np.pi * 5 * t_(d))), d, "saw"), 900) for f in [55, 55.4, 82.4, 110]])
    S["boss"] = mix(np.tanh(braam * 1.6) * env(d, a=0.04, decay=0.9) * 0.5, lowpass(noise(d), 500) * env(d, a=0.06, decay=0.5) * 0.6,
                    osc(sweep(90, 40, d), d, "sine") * env(d, decay=0.7) * 0.5)
    S["boss_hit"] = mix(osc(sweep(150, 45, 0.35), 0.35, "sine") * env(0.35, decay=0.12), lowpass(noise(0.3), 3000) * env(0.3, decay=0.06) * 0.8,
                        at(0.6, bell(79, 0.5, 0.35, 0.2) + bell(86, 0.5, 0.2, 0.15), 0.02))
    d = 2.0
    bn = noise(d)
    S["boss_down"] = mix(lowpass(bn, 800) * env(d, decay=0.6) * 1.0, highpass(bn, 3500) * env(d, decay=0.15) * 0.4,
                         osc(sweep(120, 35, d), d, "sine") * env(d, decay=0.8) * 0.6,
                         at(d, mix(*[at(1.2, bell(m, 0.5, 0.4), i * 0.1) for i, m in enumerate([79, 84, 88, 91, 96])]), 0.55))
    S["fork_warn"] = mix(note(86, 0.09, "tri", 0.5, 0.2, 0.45), at(0.3, note(81, 0.11, "tri", 0.5, 0.2, 0.45), 0.13))
    S["fork_stab"] = mix(bell(69, 0.6, 0.45, 0.25), bell(80, 0.5, 0.25, 0.15), osc(sweep(120, 50, 0.2), 0.2, "sine") * env(0.2, decay=0.06) * 0.8,
                         lowpass(noise(0.12), 2200) * env(0.12, decay=0.03) * 0.6)
    d = 1.3
    horn = mix(*[lowpass(osc(f, d, "saw"), 1400) for f in [110, 164.8, 220.5]])
    S["zone"] = mix(horn * env(d, a=0.08, decay=0.8) * 0.4, at(d, note(57, 0.6, "tri", 0.5, 0.4, 0.4), 0.55), highpass(noise(d), 800) * np.linspace(0, 1, int(SR * d)) ** 2 * env(d, decay=1.0) * 0.18)
    S["plate"] = mix(bell(91, 0.25, 0.4, 0.12), at(0.4, bell(98, 0.3, 0.35, 0.14), 0.07))
    S["plate_move"] = mix(highpass(lowpass(noise(0.45), 3000), 400) * np.sin(np.linspace(0, np.pi, int(SR * 0.45))) ** 2 * 0.5, at(0.8, bell(84, 0.4, 0.4), 0.3))
    ah = osc(sweep(320, 520, 0.35), 0.35, "saw") * env(0.35, a=0.15, decay=0.3) * 0.15 + lowpass(noise(0.35), 1800) * np.linspace(0, 0.4, int(SR * 0.35))
    choo = highpass(noise(0.22), 1800) * env(0.22, a=0.002, decay=0.06) * 0.9
    S["sneeze"] = mix(ah, at(0.65, choo, 0.38))
    S["pad"] = mix(osc(sweep(400, 1600, 0.18), 0.18, "tri") * env(0.18, decay=0.12) * 0.35, highpass(noise(0.18), 3000) * env(0.18, decay=0.08) * 0.3)
    S["grill"] = highpass(lowpass(noise(0.8), 7000), 2500) * (0.6 + 0.4 * np.abs(np.sin(2 * np.pi * 23 * t_(0.8)))) * env(0.8, a=0.05, decay=0.5) * 0.5
    S["shield_hit"] = mix(bell(96, 0.4, 0.4, 0.15), bell(103, 0.35, 0.3, 0.1), lowpass(noise(0.08), 4000) * env(0.08, decay=0.02) * 0.4)
    S["warn"] = mix(note(81, 0.09, "tri", 0.5, 0.3, 0.35), at(0.3, note(77, 0.11, "tri", 0.5, 0.3, 0.35), 0.12))
    S["tap"] = pop(1200, 1700, 0.03, 0.4)
    S["select"] = mix(pop(600, 1100, 0.06, 0.4), at(0.25, bell(91, 0.16, 0.35, 0.08), 0.05))
    S["restart"] = mix(*[at(0.9, note(m, 0.12, "tri", 0.5, 0.09, 0.4), i * 0.1) for i, m in enumerate([76, 72, 67, 72, 79])])
    wn = noise(0.5)
    S["whoosh"] = highpass(lowpass(wn, 2800), 250) * np.sin(np.linspace(0, np.pi, len(wn))) ** 2 * 0.75
    S["countdown"] = note(81, 0.16, "tri", 0.5, 0.12, 0.5) + note(93, 0.16, "sine", 0.5, 0.06, 0.2)
    S["go"] = mix(*[note(m, 0.45, "tri", 0.5, 0.3, 0.32) for m in [81, 85, 88, 93]], highpass(noise(0.3), 4000) * env(0.3, decay=0.1) * 0.15)
    S["timeup"] = mix(lowpass(osc(220, 0.6, "saw"), 1200) * env(0.6, a=0.01, decay=0.4) * 0.35, lowpass(osc(233, 0.6, "saw"), 1200) * env(0.6, a=0.01, decay=0.4) * 0.3)
    S["unlock"] = echo(mix(*[at(1.0, bell(m, 0.35, 0.4), i * 0.07) for i, m in enumerate([79, 84, 88, 91, 96, 100])]), 0.09, 0.35)
    d = 1.5
    rn = noise(d)
    S["rise"] = mix(highpass(rn, 1200) * np.linspace(0, 1, len(rn)) ** 2.5 * 0.5, osc(sweep(110, 880, d), d, "saw") * np.linspace(0, 1, int(SR * d)) ** 2 * 0.1,
                    osc(sweep(55, 110, d), d, "sine") * np.linspace(0, 1, int(SR * d)) * 0.3)
    S["impact"] = mix(osc(sweep(90, 32, 1.0), 1.0, "sine") * env(1.0, decay=0.35) * 1.0, lowpass(noise(0.6), 900) * env(0.6, decay=0.2) * 0.7,
                      highpass(noise(0.9), 4000) * env(0.9, decay=0.4) * 0.15)
    S["grow"] = mix(*[at(0.5, pop(400 * 1.25 ** i, 700 * 1.25 ** i, 0.07, 0.4), i * 0.07) for i in range(4)])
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
        mp3 = os.path.join(out, f"sfx_coil_{name}.mp3")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-ac", "1", "-ar", "44100", "-b:a", "96k", mp3], check=True)
    return mp3


if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "audio", "arcade")
    os.makedirs(out, exist_ok=True)
    for k, v in fx().items():
        print(write(k, v, out))
