"""Orbit Up sound effects: original space sounds made from oscillators and filtered noise — stardust pings, the gloop
of swallowing a planet (and a deep one for big gulps), bumps, the evolution shimmer, checkpoint rings, good and bad
gates, warp pads, jumps and landings, ice tunnels smashing or cracking, gold comets, power-ups, the black hole's
suction, near-miss swishes, falling off into space, guardian roars, meteors, the Star Tower's crystal walls, fanfares,
UI taps and the quiet space around you (a deep hum, far chimes, passing comets, solar wind). The music is composed live
in the browser (src/orbit/music.ts), so there are no music files.

usage: python scripts/gen_orbit_audio.py [out=public/audio/arcade]   (needs numpy and ffmpeg)
  Files: sfx_orbit_<name>.mp3
"""
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_honk_audio import SR, at, beep, crunch, echo, env, highpass, lowpass, mallet, mix, noise, osc, sweep, t_  # noqa: E402

rng = np.random.default_rng(20261209)


def bell(m, d=0.8, vol=1.0):
    """a glassy bell: inharmonic partials with long tails"""
    f = 440 * 2 ** ((m - 69) / 12)
    t = t_(d)
    x = np.sin(2 * np.pi * f * t) * np.exp(-t / (d * 0.4)) + 0.5 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t / (d * 0.15)) + 0.25 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t / (d * 0.06))
    return x * vol


def brass(m, d):
    f = 440 * 2 ** ((m - 69) / 12)
    return lowpass(osc(f, d, "saw") + osc(f * 1.004, d, "saw"), 2400) * env(d, a=0.02, decay=d * 0.6)


def gloop(f0, f1, f2, d):
    """a liquid gulp: down then up, with a soft attack"""
    k = int(SR * d)
    half = k // 2
    f = np.concatenate([np.geomspace(f0, f1, half), np.geomspace(f1, f2, k - half)])
    return osc(f, d) * env(d, a=0.01, decay=d * 0.5)


def shimmer(d, lo=3000, hi=9000, vol=0.4):
    return highpass(lowpass(noise(d), hi), lo) * env(d, a=0.02, decay=d * 0.4) * vol


def fx():
    S = {}
    S["tap"] = mix(beep(1700, 0.04) * 0.6, lowpass(noise(0.015), 5000) * env(0.015, decay=0.004) * 0.4)
    # a stardust grain: a tiny crystal ping (pitched up by the session as a chain grows)
    S["dust"] = mix(bell(96, 0.18, 0.55), beep(3800, 0.03) * 0.15)
    S["gulp"] = mix(gloop(520, 160, 420, 0.22) * 0.9, at(0.4, mallet(84, 0.2, 0.35, 4.0), 0.13))
    S["gulp_big"] = mix(gloop(300, 70, 200, 0.42), osc(sweep(90, 40, 0.4), 0.4) * env(0.4, decay=0.15) * 0.8, at(0.9, echo(mix(mallet(79, 0.3, 0.4), at(0.4, mallet(86, 0.3, 0.4), 0.07)), 0.09, 0.3), 0.3))
    S["bump"] = mix(osc(sweep(150, 50, 0.2), 0.2) * env(0.2, decay=0.06), lowpass(crunch(0.16, 2000, 200), 2400) * env(0.16, decay=0.04) * 0.9, at(0.5, osc(sweep(500, 220, 0.25), 0.25, "tri") * env(0.25, decay=0.1) * 0.35, 0.08))
    d = 1.6
    S["evolve"] = mix(osc(sweep(200, 1600, 0.9), 0.9, "tri") * env(0.9, a=0.3, release=0.3) * 0.25, shimmer(1.2, 4000, 10000, 0.35),
                      at(d, echo(mix(*[at(0.9, bell(m, 0.6, 0.45), i * 0.09) for i, m in enumerate([72, 76, 79, 84, 88])]), 0.11, 0.3), 0.45),
                      at(d, lowpass(osc(55, 0.8) + osc(82.5, 0.8) * 0.5, 400) * env(0.8, a=0.05, decay=0.4) * 0.6, 0.45))
    S["ring"] = echo(mix(bell(88, 0.6, 0.6), at(0.8, bell(95, 0.7, 0.5), 0.1)), 0.13, 0.35)
    S["gate_good"] = echo(mix(*[at(0.5, mallet(m, 0.2, 0.6, 5.0), i * 0.06) for i, m in enumerate([79, 84, 88])]), 0.08, 0.3)
    S["gate_bad"] = mix(lowpass(osc(196, 0.16, "saw"), 1000) * env(0.16, release=0.03), at(0.45, lowpass(osc(147, 0.22, "saw"), 900) * env(0.22, release=0.05), 0.17)) * 0.7
    d = 0.7
    S["pad"] = mix(lowpass(highpass(noise(d), 500), 5000) * np.linspace(0.2, 1, int(SR * d)) * env(d, a=0.05, release=0.25) * 0.5, lowpass(osc(sweep(110, 660, d), d, "saw"), 2200) * env(d, a=0.05, release=0.3) * 0.35)
    S["jump"] = mix(osc(sweep(260, 900, 0.22), 0.22, "tri") * env(0.22, decay=0.1) * 0.6, lowpass(noise(0.2), 3000) * env(0.2, a=0.02, decay=0.06) * 0.25)
    S["land"] = mix(osc(sweep(110, 45, 0.22), 0.22) * env(0.22, decay=0.07), lowpass(noise(0.1), 900) * env(0.1, decay=0.03) * 0.6)
    d = 0.9
    t = t_(d)
    glass = sum(np.sin(2 * np.pi * f * t) * np.exp(-t / (0.05 + 0.1 * rng.random())) * rng.uniform(0.2, 0.5) for f in [2300, 3170, 4410, 5230, 6620, 7900])
    S["smash"] = mix(highpass(noise(d), 2500) * env(d, decay=0.12) * 0.8, glass * 0.5, *[at(d, highpass(noise(0.03), 4000) * env(0.03, decay=0.008) * 0.5, 0.05 + i * 0.045) for i in range(8)], osc(sweep(120, 50, 0.25), 0.25) * env(0.25, decay=0.08) * 0.6)
    S["crack"] = mix(*[at(0.5, highpass(noise(0.012), 2000) * env(0.012, decay=0.003) * (1 - i * 0.1), i * 0.035 + rng.random() * 0.01) for i in range(7)], at(0.5, osc(sweep(300, 120, 0.2), 0.2) * env(0.2, decay=0.06) * 0.5, 0.05))
    S["comet"] = echo(mix(*[at(0.7, bell(m, 0.4, 0.5), i * 0.045) for i, m in enumerate([91, 95, 98, 103, 107])], shimmer(0.5, 5000, 11000, 0.3)), 0.08, 0.3)
    S["power"] = mix(*[at(0.6, lowpass(osc(440 * 2 ** ((m - 69) / 12), 0.09, "saw"), 3000) * env(0.09, decay=0.05) * 0.5, i * 0.06) for i, m in enumerate([72, 76, 79, 84, 88, 91])], at(0.8, bell(96, 0.4, 0.4), 0.36))
    S["shield"] = mix(osc(sweep(1600, 300, 0.25), 0.25, "tri") * env(0.25, decay=0.08) * 0.6, highpass(noise(0.15), 3000) * env(0.15, decay=0.04) * 0.4)
    d = 0.3
    S["cgate"] = mix(osc(sweep(400, 1800, d) * (1 + 0.3 * np.sin(2 * np.pi * 40 * t_(d))), d) * env(d, a=0.01, decay=0.12) * 0.6, highpass(noise(0.08), 4000) * env(0.08, decay=0.02) * 0.3)
    d = 0.6
    t = t_(d)
    S["drain"] = lowpass(osc(sweep(220, 60, d) * (1 + 0.15 * np.sin(2 * np.pi * 9 * t)), d, "saw"), 700) * env(d, a=0.05, release=0.2) * 0.7
    d = 0.32
    S["pass"] = lowpass(highpass(noise(d), 900), 4500) * np.sin(np.linspace(0, np.pi, int(SR * d))) ** 3 * 0.7
    d = 1.1
    S["fall"] = mix(osc(sweep(1200, 140, d), d, "tri") * env(d, a=0.02, release=0.3) * 0.5, lowpass(noise(d), 1500) * env(d, a=0.3, release=0.4) * 0.3)
    trom = lambda f0, f1, dd: lowpass(osc(sweep(f0, f1, dd) * (1 + 0.02 * np.sin(2 * np.pi * 6 * t_(dd))), dd, "saw"), 1100) * env(dd, a=0.03, release=0.08)
    S["fail"] = mix(trom(392, 380, 0.28) * 0.6, at(1.5, trom(349, 338, 0.28) * 0.6, 0.3), at(1.5, trom(311, 280, 0.8) * 0.6, 0.6))
    d = 1.4
    S["guardian"] = mix(gloop(240, 55, 160, 0.6), osc(sweep(80, 30, 0.6), 0.6) * env(0.6, decay=0.25) * 0.9, at(d, mix(brass(67, 0.7), brass(72, 0.7), brass(76, 0.7)) * 0.3, 0.45), at(d, shimmer(0.8, 4000, 10000, 0.3), 0.45))
    d = 1.3
    t = t_(d)
    S["roar"] = mix(lowpass(osc(sweep(90, 60, d) * (1 + 0.06 * np.sin(2 * np.pi * 11 * t)), d, "saw") + osc(sweep(92, 58, d), d, "saw"), 600) * env(d, a=0.15, release=0.5) * 0.8, lowpass(noise(d), 500) * env(d, a=0.2, release=0.5) * 0.5)
    d = 0.9
    S["meteor"] = mix(osc(sweep(2400, 300, 0.6), 0.6, "tri") * env(0.6, a=0.05, release=0.1) * 0.3, at(d, lowpass(noise(0.4), 600) * env(0.4, decay=0.15) * 0.9, 0.5), at(d, osc(sweep(90, 40, 0.3), 0.3) * env(0.3, decay=0.1) * 0.7, 0.5))
    d = 1.6
    t = t_(d)
    roll = lowpass(noise(d), 1200) * (0.5 + 0.5 * (np.sin(2 * np.pi * (8 + 10 * t) * t) > 0)) * np.linspace(0.3, 1, int(SR * d))
    S["tower"] = mix(roll * env(d, a=0.1, release=0.2) * 0.5, at(d + 0.6, mix(brass(72, 0.6), brass(79, 0.6)) * 0.3, d - 0.1))
    S["block"] = mix(*[at(0.5, highpass(noise(0.03), 3000) * env(0.03, decay=0.01) * 0.5, i * 0.03) for i in range(4)], bell(84, 0.4, 0.5), osc(sweep(140, 60, 0.15), 0.15) * env(0.15, decay=0.05) * 0.7)
    t = t_(0.4)
    S["block_fail"] = mix(osc(sweep(120, 70, 0.3), 0.3) * env(0.3, decay=0.08), (np.sin(2 * np.pi * 410 * t) + 0.5 * np.sin(2 * np.pi * 1030 * t)) * np.exp(-t / 0.07) * 0.4)
    d = 2.0
    S["clear"] = mix(at(d, brass(67, 0.18) * 0.35, 0), at(d, brass(72, 0.18) * 0.35, 0.15), at(d, brass(76, 0.18) * 0.35, 0.3), at(d, mix(brass(79, 0.9), brass(84, 0.9), brass(88, 0.9)) * 0.3, 0.45),
                     at(d, echo(mix(*[at(0.7, bell(m, 0.5, 0.4), i * 0.06) for i, m in enumerate([91, 95, 98, 103])]), 0.1, 0.3), 0.5), at(d, shimmer(1.0, 5000, 11000, 0.3), 0.45))
    S["next"] = mix(lowpass(highpass(noise(0.6), 400), 4000) * np.linspace(0, 1, int(SR * 0.6)) * env(0.6, release=0.15) * 0.45, at(1.0, echo(mix(bell(84, 0.4, 0.5), at(0.5, bell(91, 0.45, 0.5), 0.12)), 0.1, 0.3), 0.45))
    d = 0.6
    S["whoosh"] = lowpass(highpass(noise(d), 500), 3800) * np.sin(np.linspace(0, np.pi, int(SR * d))) ** 2 * 0.8
    S["start"] = mix(brass(72, 0.2) * 0.5, at(0.8, brass(79, 0.5) * 0.55, 0.22), at(0.8, bell(91, 0.5, 0.4), 0.22))
    S["select"] = mix(mallet(84, 0.2, 0.6, 5.0), at(0.3, mallet(91, 0.25, 0.6, 5.0), 0.06))
    S["restart"] = echo(mix(*[at(0.5, mallet(m, 0.22, 0.55), i * 0.05) for i, m in enumerate([72, 76, 79, 84])]), 0.08, 0.3)
    d = 0.9
    S["respawn"] = mix(osc(sweep(300, 1200, 0.5), 0.5, "tri") * env(0.5, a=0.05, decay=0.2) * 0.4, at(d, bell(88, 0.5, 0.5), 0.35), shimmer(0.6, 4000, 9000, 0.25))
    S["bonus"] = echo(mix(*[at(0.8, mallet(m, 0.25, 0.55, 5.0), i * 0.07) for i, m in enumerate([76, 79, 84, 88, 91])]), 0.09, 0.32)
    # space around you (played quietly, panned wide)
    d = 3.0
    t = t_(d)
    S["amb_hum"] = lowpass(osc(55 * (1 + 0.004 * np.sin(2 * np.pi * 0.3 * t)), d) + osc(82.6, d) * 0.6 + osc(110.3, d, "tri") * 0.3, 500) * env(d, a=0.8, release=1.0) * 0.6
    S["amb_chime"] = echo(mix(bell(100, 0.8, 0.4), at(1.2, bell(103, 0.8, 0.3), 0.3), at(1.2, bell(107, 0.6, 0.25), 0.55)), 0.21, 0.4, 4)
    d = 1.8
    S["amb_comet"] = lowpass(highpass(noise(d), 700), 3000) * np.sin(np.linspace(0, np.pi, int(SR * d))) ** 4 * 0.6
    d = 2.6
    t = t_(d)
    S["amb_wind"] = lowpass(highpass(noise(d), 300), 1100) * (0.55 + 0.45 * np.sin(2 * np.pi * 0.7 * t)) * env(d, a=0.6, release=0.8) * 0.6
    # hearts, hits, bumpers, speed, asteroids, wind, out of hearts
    S["heart"] = echo(mix(*[at(0.7, bell(m, 0.45, 0.5), i * 0.07) for i, m in enumerate([84, 88, 91, 96])], osc(sweep(400, 900, 0.2), 0.2, "tri") * env(0.2, decay=0.08) * 0.3), 0.09, 0.3)
    S["hurt"] = mix(osc(sweep(420, 140, 0.3), 0.3, "saw") * env(0.3, decay=0.1) * 0.35, lowpass(crunch(0.2, 1600, 180), 2000) * env(0.2, decay=0.05) * 0.6, at(0.5, (np.sin(2 * np.pi * 330 * t_(0.18)) + 0.4 * np.sin(2 * np.pi * 495 * t_(0.18))) * np.exp(-t_(0.18) / 0.05) * 0.4, 0.06))
    d = 0.35
    t = t_(d)
    S["bumper"] = mix(np.sin(2 * np.pi * sweep(180, 620, d) * t * 0.0 + np.cumsum(sweep(180, 620, d)) * 2 * np.pi / SR) * env(d, decay=0.12) * 0.7, (np.sin(2 * np.pi * 1300 * t) * np.exp(-t / 0.03)) * 0.3)
    d = 0.6
    S["speedup"] = mix(lowpass(osc(sweep(140, 560, d), d, "saw"), 2600) * env(d, a=0.04, release=0.2) * 0.35, lowpass(highpass(noise(d), 600), 5000) * np.linspace(0.2, 1, int(SR * d)) * env(d, a=0.05, release=0.2) * 0.4, at(d, bell(91, 0.3, 0.35), 0.3))
    d = 1.1
    t = t_(d)
    S["whistle"] = mix(np.sin(np.cumsum(sweep(2600, 700, d)) * 2 * np.pi / SR) * env(d, a=0.15, release=0.05) * 0.25, lowpass(highpass(noise(d), 1500), 6000) * np.linspace(0.1, 1, int(SR * d)) * 0.25)
    d = 0.9
    S["impact"] = mix(osc(sweep(120, 35, 0.5), 0.5) * env(0.5, decay=0.18), lowpass(noise(0.6), 900) * env(0.6, decay=0.16) * 0.9, at(d, lowpass(crunch(0.3, 900, 120), 1500) * env(0.3, decay=0.08) * 0.6, 0.03))
    d = 0.8
    S["gust"] = lowpass(highpass(noise(d), 250), 1800) * np.sin(np.linspace(0, np.pi, int(SR * d))) ** 1.5 * 0.9
    d = 1.8
    S["out"] = mix(trom(330, 320, 0.3) * 0.6, at(d, trom(294, 285, 0.3) * 0.6, 0.32), at(d, trom(262, 250, 0.3) * 0.6, 0.64), at(d, trom(196, 170, 0.9) * 0.6, 0.96), at(d, lowpass(noise(0.8), 500) * env(0.8, decay=0.3) * 0.4, 0.96))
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
        mp3 = os.path.join(out, f"sfx_orbit_{name}.mp3")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-ac", "1", "-ar", "44100", "-b:a", "96k", mp3], check=True)
    return mp3


if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "audio", "arcade")
    os.makedirs(out, exist_ok=True)
    names = []
    for k, v in fx().items():
        write(k, v, out)
        names.append(k)
    print(len(names), "sounds:", " ".join(names))
