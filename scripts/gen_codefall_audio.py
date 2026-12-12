"""Codefall Racer sound effects: original synth and digital sounds made from oscillators, filtered noise and
bit-crushing — boost pad zaps, the OVERCLOCK surge, data-shard pings, draft lock-ins, scrapes and bumps, takedown
crashes and de-rez glitches, falling code blocks (warning, impact, smash), firewall lasers, UPLINK gate chimes, clock
ticks, the delete sweep, overtakes, jumps and landings, ring tunnels, the collapse rumble, the Sentinel boss (roar,
hits, shots, bounces, its fall), finish and win fanfares, system failure, stage-start stings (riser + braam),
camera whooshes, near misses, UI taps, the city around you (data chatter, server hum, far glitches, digital
wind), hearts (pick-up chime, losing one, running out), the turbo ring surge, data-mine blasts and virus hits. The music is composed live in the browser (src/codefall/music.ts), so there are no music files.

usage: python scripts/gen_codefall_audio.py [out=public/audio/arcade]   (needs numpy and ffmpeg)
  Files: sfx_codefall_<name>.mp3
"""
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_honk_audio import SR, at, beep, crunch, echo, env, highpass, lowpass, mix, noise, osc, sweep, t_  # noqa: E402

rng = np.random.default_rng(20261212)


def mtof(m):
    return 440 * 2 ** ((m - 69) / 12)


def crush(x, bits=5, hold=6):
    """bit-crush: fewer amplitude steps and a sample-and-hold (the digital grit)"""
    y = np.repeat(x[::hold], hold)[: len(x)]
    q = 2 ** bits
    return np.round(y * q) / q


def drive(x, k=3.0):
    return np.tanh(x * k) / np.tanh(k)


def saw2(f, d, det=0.008):
    return osc(f, d, "saw") + osc(f * (1 + det) if np.isscalar(f) else np.asarray(f) * (1 + det), d, "saw")


def square(f, d):
    return np.sign(osc(f, d))


def blip(m, d=0.08, kind="square", vol=1.0):
    f = mtof(m)
    x = square(f, d) * 0.5 if kind == "square" else osc(f, d, kind)
    return x * env(d, a=0.002, decay=d * 0.45) * vol


def riser(d, f0=300, f1=6000, vol=0.5):
    """filtered noise that climbs (a stage-start build)"""
    n = noise(d)
    k = int(SR * d)
    out = np.zeros(k)
    seg = 8
    for i in range(seg):
        a, b = i * k // seg, (i + 1) * k // seg
        fc = f0 * (f1 / f0) ** (i / seg)
        out[a:b] = highpass(lowpass(n[a:b], fc * 1.6), fc * 0.5)
    return out * np.linspace(0.05, 1, k) ** 2 * vol


def braam(m, d, vol=1.0):
    """a cinematic synth brass hit: stacked detuned saws, low-passed, with a slow fall"""
    f = mtof(m)
    x = mix(saw2(f, d, 0.01), saw2(f * 1.5, d, 0.012) * 0.6, saw2(f / 2, d, 0.006) * 0.8)
    return drive(lowpass(x, 900) * env(d, a=0.03, decay=d * 0.5), 2.0) * vol


def zap(f0, f1, d, vol=1.0):
    return square(sweep(f0, f1, d), d) * env(d, a=0.002, decay=d * 0.4) * 0.5 * vol


def whoosh(d, lo=400, hi=4000, vol=0.8):
    n = noise(d)
    k = int(SR * d)
    shape = np.sin(np.linspace(0, np.pi, k)) ** 2
    return highpass(lowpass(n, hi), lo) * shape * vol


def boom(d=0.6, f0=90, f1=30, vol=1.0):
    return mix(osc(sweep(f0, f1, d), d) * env(d, decay=d * 0.35) * vol, lowpass(noise(d), 300) * env(d, decay=d * 0.2) * 0.6 * vol)


def chord(ms, d, kind="saw", cut=2600, vol=0.4):
    return lowpass(mix(*[saw2(mtof(m), d) if kind == "saw" else square(mtof(m), d) * 0.6 for m in ms]), cut) * env(d, a=0.01, decay=d * 0.5) * vol


def fx():
    S = {}
    S["tap"] = mix(blip(96, 0.03, "sine", 0.6), crush(lowpass(noise(0.02), 6000) * env(0.02, decay=0.004), 4, 3) * 0.4)
    S["select"] = mix(blip(84, 0.06, "square", 0.6), at(0.16, blip(91, 0.08, "square", 0.6), 0.05))
    S["count"] = echo(mix(blip(81, 0.16, "square", 0.8), blip(93, 0.1, "sine", 0.3)), 0.09, 0.25, 2)
    S["go"] = mix(echo(mix(blip(93, 0.35, "square", 0.8), blip(88, 0.35, "square", 0.5), blip(81, 0.35, "square", 0.5)), 0.1, 0.3, 3), whoosh(0.5, 800, 7000, 0.5))
    # boost pad: a zap that climbs + an air rush
    S["pad"] = mix(zap(220, 2400, 0.28, 0.7), whoosh(0.4, 1200, 8000, 0.6), at(0.4, blip(96, 0.1, "sine", 0.3), 0.18))
    # OVERCLOCK: a big turbine surge with a boom underneath
    d = 1.1
    S["oc"] = mix(saw2(sweep(80, 900, d), d) * env(d, a=0.05, decay=0.5) * 0.3, whoosh(d, 600, 9000, 0.7), boom(0.6, 120, 40, 0.8),
                  at(d, zap(400, 3200, 0.5, 0.5), 0.05))
    S["oc_ready"] = echo(mix(blip(84, 0.07), at(0.3, blip(88, 0.07), 0.07), at(0.3, blip(91, 0.07), 0.14), at(0.4, blip(96, 0.12, "sine", 0.8), 0.21)), 0.08, 0.3, 2)
    S["draft"] = mix(whoosh(0.6, 300, 2600, 0.5), osc(sweep(300, 600, 0.5), 0.5, "tri") * env(0.5, a=0.15, release=0.2) * 0.25)
    # a data shard: a crystal digital ping (the session pitches it up as a chain grows)
    S["bit"] = mix(osc(mtof(98), 0.16) * env(0.16, decay=0.05) * 0.6, osc(mtof(98) * 2.01, 0.1) * env(0.1, decay=0.02) * 0.25, crush(osc(mtof(110), 0.04) * env(0.04, decay=0.01), 4, 4) * 0.2)
    S["scrape"] = mix(highpass(crunch(0.32, 6000, 1500), 1200) * env(0.32, a=0.01, decay=0.15) * 0.9, zap(1800, 900, 0.2, 0.25))
    S["bump"] = mix(osc(sweep(160, 50, 0.2), 0.2) * env(0.2, decay=0.06), lowpass(crunch(0.16, 2400, 200), 2600) * env(0.16, decay=0.05) * 0.8, at(0.3, osc(mtof(76), 0.2) * env(0.2, decay=0.04) * 0.25, 0.01))
    # takedown: a heavy hit, a glassy break and a de-rez glitch
    d = 0.9
    S["takedown"] = mix(boom(0.5, 140, 40, 1.0), highpass(noise(0.4), 3000) * env(0.4, decay=0.1) * 0.6,
                        at(d, crush(osc(sweep(1600, 120, 0.6), 0.6, "saw") * env(0.6, decay=0.25), 4, 10) * 0.5, 0.08))
    S["derez"] = mix(crush(osc(sweep(2400, 80, 0.7), 0.7, "saw") * env(0.7, decay=0.3), 3, 14) * 0.6,
                     *[at(0.8, blip(int(rng.integers(84, 104)), 0.03, "square", 0.25), float(i * 0.05)) for i in range(10)])
    S["respawn"] = mix(osc(sweep(200, 1600, 0.6), 0.6, "tri") * env(0.6, a=0.3, release=0.2) * 0.35, highpass(lowpass(noise(0.7), 9000), 3500) * env(0.7, a=0.3, decay=0.2) * 0.3,
                       at(0.8, blip(91, 0.15, "sine", 0.6), 0.55))
    # falling code blocks
    S["block_warn"] = mix(*[at(0.62, blip(86 if i % 2 == 0 else 81, 0.13, "square", 0.6), i * 0.155) for i in range(4)])
    S["block_land"] = mix(boom(0.8, 70, 25, 1.2), crush(lowpass(noise(0.3), 2000) * env(0.3, decay=0.08), 4, 8) * 0.7)
    S["smash"] = mix(highpass(noise(0.45), 2500) * env(0.45, decay=0.12) * 0.7, *[at(0.6, blip(int(rng.integers(90, 108)), 0.05, "sine", 0.35), float(rng.uniform(0, 0.25))) for _ in range(9)], boom(0.3, 120, 50, 0.5))
    S["laser"] = mix(drive(square(sweep(140, 120, 0.35), 0.35) * 0.5 + osc(1900, 0.35) * 0.15, 2.5) * env(0.35, a=0.005, decay=0.15) * 0.5, highpass(noise(0.35), 5000) * env(0.35, decay=0.06) * 0.3)
    S["gate"] = echo(mix(blip(84, 0.2, "sine", 0.7), at(0.5, blip(88, 0.2, "sine", 0.7), 0.06), at(0.5, blip(91, 0.3, "sine", 0.8), 0.12), at(0.5, blip(96, 0.3, "sine", 0.4), 0.12)), 0.1, 0.3, 3)
    S["tick"] = mix(blip(100, 0.025, "square", 0.6), lowpass(noise(0.02), 3000) * env(0.02, decay=0.004) * 0.3)
    S["delete_warn"] = mix(*[at(0.9, osc(sweep(380, 300, 0.2), 0.2, "saw") * env(0.2, a=0.02, decay=0.1) * 0.5, i * 0.3) for i in range(3)])
    S["delete"] = mix(crush(osc(sweep(1800, 60, 0.6), 0.6, "saw") * env(0.6, decay=0.25), 3, 12) * 0.6, whoosh(0.5, 300, 5000, 0.6), boom(0.5, 100, 30, 0.6))
    S["overtake"] = mix(whoosh(0.35, 600, 6000, 0.6), at(0.4, blip(88, 0.08, "square", 0.45), 0.12), at(0.4, blip(95, 0.1, "square", 0.45), 0.19))
    S["lose_place"] = mix(blip(83, 0.09, "square", 0.45), at(0.25, blip(76, 0.12, "square", 0.45), 0.08))
    S["jump"] = mix(osc(sweep(200, 900, 0.3), 0.3, "tri") * env(0.3, decay=0.15) * 0.6, whoosh(0.4, 800, 6000, 0.4))
    S["land"] = mix(osc(sweep(120, 45, 0.25), 0.25) * env(0.25, decay=0.07), lowpass(noise(0.25), 1600) * env(0.25, decay=0.05) * 0.6, at(0.4, highpass(noise(0.2), 4000) * env(0.2, decay=0.06) * 0.3, 0.03))
    S["ring"] = mix(whoosh(0.5, 1000, 9000, 0.55), at(0.6, osc(mtof(91), 0.4) * env(0.4, decay=0.12) * 0.3, 0.12), at(0.6, osc(mtof(98), 0.35) * env(0.35, decay=0.1) * 0.2, 0.15))
    d = 1.6
    S["wave"] = mix(lowpass(noise(d), 260) * env(d, a=0.3, decay=0.9) * 1.2, crush(lowpass(noise(d), 1400), 3, 20) * env(d, a=0.4, decay=0.6) * 0.3, osc(sweep(55, 35, d), d) * env(d, a=0.2, decay=0.8) * 0.6)
    # the Sentinel
    d = 1.4
    S["boss_roar"] = mix(drive(mix(saw2(sweep(70, 48, d), d, 0.02), saw2(sweep(105, 70, d), d, 0.015) * 0.6), 3.0) * env(d, a=0.15, decay=0.7) * 0.5,
                         crush(lowpass(noise(d), 900) * env(d, a=0.1, decay=0.5), 4, 10) * 0.4)
    S["boss_hit"] = mix(boom(0.4, 160, 60, 0.9), osc(mtof(79), 0.4) * env(0.4, decay=0.08) * 0.4, osc(mtof(79) * 2.7, 0.3) * env(0.3, decay=0.04) * 0.25, zap(2400, 600, 0.2, 0.4))
    d = 2.4
    S["boss_down"] = mix(boom(1.4, 90, 22, 1.4), highpass(noise(1.0), 1500) * env(1.0, decay=0.3) * 0.6,
                         at(d, crush(osc(sweep(1200, 50, 1.2), 1.2, "saw") * env(1.2, decay=0.5), 3, 16) * 0.5, 0.15),
                         at(d, braam(52, 1.4, 0.7), 0.6), at(d, chord([76, 80, 83], 1.2, "saw", 3200, 0.35), 0.9))
    S["boss_shot"] = mix(zap(1400, 220, 0.3, 0.8), whoosh(0.3, 1000, 6000, 0.35))
    S["boss_bounce"] = mix(osc(sweep(300, 900, 0.18), 0.18, "tri") * env(0.18, decay=0.07) * 0.6, lowpass(noise(0.12), 2500) * env(0.12, decay=0.03) * 0.4)
    # finish and results
    S["finish"] = mix(whoosh(0.7, 600, 8000, 0.6), echo(mix(blip(88, 0.25, "square", 0.6), blip(92, 0.25, "square", 0.45), blip(95, 0.25, "square", 0.45)), 0.11, 0.3, 3))
    d = 2.0
    S["win"] = mix(*[at(d, chord(c, 0.5 if i < 3 else 1.2, "saw", 3400, 0.4), i * 0.16) for i, c in enumerate([[72, 76, 79], [74, 77, 81], [76, 79, 83], [79, 84, 88]])],
                   at(d, highpass(lowpass(noise(1.2), 10000), 4000) * env(1.2, a=0.1, decay=0.4) * 0.25, 0.48))
    d = 2.0
    S["fail"] = mix(crush(mix(osc(sweep(600, 70, 1.4), 1.4, "saw"), osc(sweep(450, 55, 1.4), 1.4, "saw") * 0.7) * env(1.4, decay=0.6), 3, 18) * 0.45,
                    at(d, braam(40, 1.4, 0.6), 0.1), *[at(d, blip(int(rng.integers(70, 96)), 0.04, "square", 0.25), float(rng.uniform(0, 0.6))) for _ in range(8)])
    # next stage: a short riser into a braam with a bright ping on top
    d = 1.8
    S["next"] = mix(riser(0.8, 400, 8000, 0.5), at(d, braam(45, 1.0, 0.8), 0.78), at(d, echo(blip(93, 0.3, "sine", 0.5), 0.12, 0.35, 3), 0.8), at(d, boom(0.6, 100, 35, 0.7), 0.78))
    S["whoosh"] = whoosh(0.55, 300, 5000, 0.8)
    d = 1.6
    S["final"] = mix(braam(43, 1.4, 0.9), at(d, braam(46, 1.0, 0.7), 0.42), riser(0.4, 1000, 9000, 0.3))
    S["glitch"] = mix(*[at(0.5, crush(osc(float(rng.uniform(200, 2400)), 0.04, "saw") * env(0.04, decay=0.02), 3, int(rng.integers(6, 20))) * 0.5, float(i * 0.045)) for i in range(9)],
                      crush(highpass(noise(0.4), 2000) * env(0.4, decay=0.15), 2, 12) * 0.3)
    S["near"] = mix(whoosh(0.28, 1500, 9000, 0.7), at(0.3, zap(1200, 700, 0.12, 0.2), 0.06))
    S["tile"] = mix(osc(mtof(86), 0.14) * env(0.14, decay=0.04) * 0.5, crush(osc(mtof(98), 0.05) * env(0.05, decay=0.015), 4, 4) * 0.25)
    d = 1.4
    S["start"] = mix(riser(0.6, 300, 6000, 0.4), at(d, chord([69, 76, 81], 0.8, "saw", 3000, 0.4), 0.58), at(d, boom(0.5, 110, 40, 0.6), 0.58))
    # the city around you (quiet, panned and played at random by the session)
    d = 2.2
    S["amb_data"] = mix(*[at(d, blip(int(rng.integers(88, 112)), 0.025, "square", 0.25 * float(rng.uniform(0.4, 1))), float(rng.uniform(0, d - 0.1))) for _ in range(22)]) * np.linspace(1, 0.6, int(SR * d))
    d = 2.6
    S["amb_hum"] = mix(osc(55, d) * 0.5 + osc(110.4, d) * 0.25 + osc(165, d) * 0.08, lowpass(noise(d), 200) * 0.3) * np.sin(np.linspace(0, np.pi, int(SR * d))) ** 1.2
    d = 1.4
    S["amb_glitch"] = echo(mix(*[at(d * 0.6, crush(osc(float(rng.uniform(300, 1800)), 0.05, "saw") * env(0.05, decay=0.02), 3, 10) * 0.35, float(i * 0.06)) for i in range(6)]), 0.14, 0.4, 4)
    d = 2.6
    S["amb_wind"] = lowpass(highpass(noise(d), 500), 3200) * np.sin(np.linspace(0, np.pi, int(SR * d))) ** 1.5 * 0.7 + crush(highpass(noise(d), 6000), 3, 4) * np.sin(np.linspace(0, np.pi, int(SR * d))) ** 3 * 0.08
    # a heart picked up: a warm rising two-note chime with a sparkle
    S["heart"] = echo(mix(osc(mtof(84), 0.22) * env(0.22, a=0.005, decay=0.09) * 0.6, at(0.5, osc(mtof(91), 0.3) * env(0.3, a=0.005, decay=0.12) * 0.6, 0.09),
                          at(0.5, osc(mtof(96), 0.25) * env(0.25, decay=0.08) * 0.3, 0.09), highpass(noise(0.3), 7000) * env(0.3, a=0.05, decay=0.1) * 0.12), 0.09, 0.3, 3)
    # a heart lost: a falling buzzy two-note drop and a thud
    S["hurt"] = mix(drive(square(sweep(mtof(76), mtof(64), 0.32), 0.32), 1.8) * env(0.32, a=0.005, decay=0.14) * 0.45, boom(0.35, 110, 45, 0.7),
                    at(0.6, crush(osc(sweep(900, 200, 0.25), 0.25, "saw") * env(0.25, decay=0.1), 4, 8) * 0.25, 0.12))
    # out of hearts: a long power-down with a low hit
    d = 1.3
    S["out"] = mix(osc(sweep(420, 40, d), d, "saw") * env(d, a=0.01, decay=0.6) * 0.4, boom(0.9, 90, 25, 1.0),
                   crush(lowpass(noise(d), 1800) * env(d, decay=0.4), 3, 12) * 0.35, at(d, blip(64, 0.3, "square", 0.3), 0.35))
    # the turbo ring: a bigger, brighter boost than a pad (a double zap, a rush and a shimmer)
    d = 0.9
    S["turbo"] = mix(zap(180, 3600, 0.4, 0.75), at(d, zap(300, 5200, 0.35, 0.5), 0.12), whoosh(0.8, 900, 10000, 0.7), boom(0.4, 130, 50, 0.6),
                     at(d, echo(blip(100, 0.08, "sine", 0.35), 0.07, 0.35, 3), 0.3))
    # a data mine going off: a sharp crack and a crushed blast
    S["mine"] = mix(boom(0.6, 160, 35, 1.1), crush(highpass(noise(0.4), 1500) * env(0.4, decay=0.1), 3, 6) * 0.8, zap(2600, 300, 0.2, 0.4))
    # a virus hit: a wobbling glitch smear
    d = 0.6
    S["virus"] = mix(crush(osc(sweep(700, 140, d), d, "saw") * (0.6 + 0.4 * np.sin(t_(d) * 2 * np.pi * 28)) * env(d, decay=0.25), 3, 9) * 0.6,
                     lowpass(noise(d), 1200) * env(d, decay=0.2) * 0.4, boom(0.3, 100, 40, 0.5))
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
        mp3 = os.path.join(out, f"sfx_codefall_{name}.mp3")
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
