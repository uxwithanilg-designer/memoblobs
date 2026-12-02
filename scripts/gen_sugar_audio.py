"""Sugarfall sound effects, synthesised from scratch (numpy + scipy; no samples, all original): menu taps and chimes,
the candy select pluck, the swap whoosh and the cartoon "nope" when a swap doesn't match, soft landings, two candy pops
(the game pitches them up with every cascade), five rising combo stingers, the shuffle, the hint sparkle; making each
special (a rocket zip, a bomb whump, pixie wings, a prism shimmer) and setting them off (rocket streaks, bombs, pixie
fly-bys and hits, the prism sweep, cross rockets, the mega bomb, the board wipe, the colour convert); every obstacle
(jelly squish, frosting cracks and shatters, toffee crate knocks and breaks, chocolate squelch and creep, the licorice
snap); cherries dropping and landing; target ticks and chimes, the low-moves tick-tock, out of moves, the round and
stage jingles and stingers, the sugar-rush rockets; each boss's entrance, roar, hit, hurt, spell, strike and fall; the
rival's chirps and taunts, duel win and loss; Pip's and the friends' cheers and worries; and every land's ambience.

usage: python scripts/gen_sugar_audio.py [out-dir]          (default: public/audio/arcade)
  Files: sfx_sugar_<name>.mp3 (mono). Needs ffmpeg on PATH or the imageio-ffmpeg package. SUGAR_ONLY=a,b writes those.
"""
import os
import shutil
import subprocess
import sys
import tempfile
import wave

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

SR = 44100
RNG = np.random.default_rng(20261202)
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "..", "public", "audio", "arcade")


def ffmpeg():
    exe = shutil.which("ffmpeg")
    if exe: return exe
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()


def n_(d): return max(1, int(round(d * SR)))
def tt(d): return np.arange(n_(d)) / SR
def noise(d): return RNG.standard_normal(n_(d))
def mtof(m): return 440.0 * 2 ** ((m - 69) / 12)
def env(d, a=0.005, dec=0.2):
    t = tt(d)
    return np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a) / max(dec, 1e-4))
def adsr(d, a, dcy, s, r):
    t = tt(d)
    e = np.where(t < a, t / max(a, 1e-4), s + (1 - s) * np.exp(-(t - a) / max(dcy, 1e-4)))
    return e * np.clip((d - t) / max(r, 1e-4), 0, 1)
def sweep(f0, f1, d, kind="sine"):
    t = tt(d); f = f0 * (f1 / f0) ** (t / d); ph = 2 * np.pi * np.cumsum(f) / SR
    if kind == "saw": return 2 * ((ph / (2 * np.pi)) % 1) - 1
    if kind == "square": return np.sign(np.sin(ph))
    if kind == "tri": return 2 * np.abs(2 * ((ph / (2 * np.pi)) % 1) - 1) - 1
    return np.sin(ph)
def tone(f, d, kind="sine"): return sweep(f, f * 1.0001, d, kind)
def filt(y, kind, f, order=2):
    if kind == "bp":
        lo, hi = f; sos = butter(order, [max(20, lo), min(SR / 2 - 100, hi)], btype="band", fs=SR, output="sos")
    else:
        sos = butter(order, min(SR / 2 - 100, max(20, f)), btype="low" if kind == "lp" else "high", fs=SR, output="sos")
    return sosfilt(sos, y)
def place(y, x, at, g=1.0):
    o = int(at * SR)
    if o >= len(y): return y
    k = min(len(x), len(y) - o); y[o:o + k] += x[:k] * g; return y
def blank(d): return np.zeros(n_(d))
def mx(*a):
    y = np.zeros(max(len(x) for x in a))
    for x in a: y[: len(x)] += x
    return y
def verb(y, size=0.8, wet=0.25):
    ir = noise(size) * np.exp(-tt(size) / (size * 0.28)); ir = filt(ir, "lp", 6000); ir /= np.sqrt(np.sum(ir ** 2)) + 1e-9
    w = fftconvolve(y, ir)[: len(y) + n_(size)]; dry = np.concatenate([y, np.zeros(len(w) - len(y))])
    return dry * (1 - wet) + w * wet
def bell(f, d, bright=1.0):
    t = tt(d); parts = [(1, 1, d * 0.6), (2.76, 0.5 * bright, d * 0.25), (5.4, 0.3 * bright, d * 0.12), (8.9, 0.15 * bright, d * 0.06)]
    return sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / dec) for r, a, dec in parts)
def glock(m, d=0.6): return bell(mtof(m), d, 0.7)
def marimba(m, d=0.4):
    f = mtof(m); t = tt(d)
    return (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t / 0.03)) * np.exp(-t / (d * 0.3))
def pluck(m, d=0.3, bright=4000):
    f = mtof(m); t = tt(d)
    y = sum((0.6 ** k) * np.sin(2 * np.pi * f * (k + 1) * t) for k in range(6)) * np.exp(-t / (d * 0.25))
    return filt(y, "lp", bright)
def chip(m, d=0.12, duty="square"): return tone(mtof(m), d, duty) * env(d, 0.002, d * 0.6)
def thud(f0=110, f1=40, d=0.3, g=1.0): return sweep(f0, f1, d) * env(d, 0.002, d * 0.35) * g
def whoosh(d, lo, hi, g=1.0, up=True):
    y = noise(d); n = 8; out = np.zeros_like(y); seg = len(y) // n
    for i in range(n):
        k = i / (n - 1); f = lo + (hi - lo) * (k if up else 1 - k)
        out[i * seg:(i + 1) * seg] = filt(y, "bp", (f * 0.6, f * 1.6))[i * seg:(i + 1) * seg]
    return out * np.sin(np.pi * np.linspace(0, 1, len(out))) ** 1.5 * g
def crunch(d, lo, hi, dec, g=1.0): return filt(noise(d), "bp", (lo, hi)) * env(d, 0.001, dec) * g
def boom(d=1.0, g=1.0):
    return mx(thud(110, 32, d * 0.6, 1.5 * g), filt(noise(d), "lp", 1600) * env(d, 0.003, d * 0.3) * g, filt(noise(d), "bp", (1800, 7000)) * env(d, 0.001, 0.07) * 0.4 * g)
def voice(f0, f1, d, vowel="a", g=1.0, grit=0.0):
    src = sweep(f0, f1, d, "saw") + grit * noise(d) * 0.4
    F = {"a": (800, 1200), "o": (450, 800), "e": (500, 1800), "u": (325, 700), "i": (300, 2300)}[vowel]
    y = filt(src, "bp", (F[0] * 0.7, F[0] * 1.3)) + 0.6 * filt(src, "bp", (F[1] * 0.8, F[1] * 1.2))
    return y * adsr(d, 0.02, 0.1, 0.7, 0.08) * g
def arp(notes, step, d, fn=glock, g=1.0):
    y = blank(step * len(notes) + d)
    for i, m in enumerate(notes): place(y, fn(m, d) * g, i * step)
    return y
def sparkle(d=0.5, n=8, lo=84, hi=100):
    y = blank(d)
    for _ in range(n): place(y, bell(mtof(RNG.uniform(lo, hi)), 0.25, 1.2) * 0.25, RNG.random() * (d - 0.25))
    return y
def chord(ms, d, kind="saw", cut=2500):
    y = sum(tone(mtof(m), d, kind) for m in ms) / len(ms)
    return filt(y, "lp", cut) * adsr(d, 0.02, 0.3, 0.6, 0.3)


def S():
    s = {}
    # ---- menus
    s["tap"] = mx(tone(1500, 0.05) * env(0.05, 0.001, 0.015) * 0.5, crunch(0.03, 3000, 9000, 0.006, 0.3))
    s["open"] = arp([79, 86], 0.06, 0.3, marimba)
    s["close"] = arp([84, 77], 0.06, 0.3, marimba)
    s["buy"] = mx(arp([84, 88, 91, 96], 0.05, 0.4), sparkle(0.6, 6))
    s["coin"] = mx(bell(mtof(93), 0.4, 1.2) * 0.7, place(blank(0.5), bell(mtof(100), 0.35, 1.2) * 0.5, 0.06))
    # ---- the board
    s["select"] = sweep(600, 980, 0.07, "tri") * env(0.07, 0.002, 0.03) * 0.7
    s["swap"] = mx(whoosh(0.16, 900, 3800, 0.8), sweep(380, 620, 0.12, "tri") * env(0.12, 0.004, 0.05) * 0.4)
    s["nope"] = mx(sweep(330, 300, 0.09, "square") * env(0.09, 0.002, 0.05) * 0.3, place(blank(0.3), sweep(250, 220, 0.12, "square") * env(0.12, 0.002, 0.07) * 0.3, 0.1))
    s["nope"] = filt(s["nope"], "lp", 2200)
    s["land"] = mx(thud(160, 70, 0.08, 0.8), crunch(0.03, 800, 3000, 0.008, 0.1))
    s["pop"] = mx(sweep(1100, 260, 0.11) * env(0.11, 0.001, 0.05), crunch(0.02, 2000, 8000, 0.004, 0.35), place(blank(0.2), bell(mtof(96), 0.12, 1.3) * 0.18, 0.02))
    s["pop2"] = mx(sweep(420, 1400, 0.08, "tri") * env(0.08, 0.001, 0.04) * 0.8, crunch(0.02, 1500, 7000, 0.004, 0.3), place(blank(0.2), bell(mtof(99), 0.12, 1.3) * 0.15, 0.03))
    base = [72, 76, 79, 84, 88, 91, 96]
    for k in range(1, 6):
        notes = base[: 2 + k]
        y = arp([n + k for n in notes], 0.055, 0.45, glock)
        if k >= 3: y = mx(y, chord([60 + k, 64 + k, 67 + k], 0.8, "tri", 3000) * 0.3)
        if k >= 4: y = mx(y, sparkle(1.0, 10))
        s[f"sweet{k}"] = verb(y, 0.8, 0.22)
    s["shuffle"] = mx(*[place(blank(0.7), whoosh(0.12, 1200, 4000, 0.4), i * 0.07) for i in range(8)], sparkle(0.7, 5))
    s["hint"] = sparkle(0.5, 5, 90, 104) * 0.7
    # ---- specials made
    s["makeRocket"] = mx(sweep(400, 2200, 0.18, "saw") * env(0.18, 0.005, 0.1) * 0.25, place(blank(0.4), bell(mtof(91), 0.3) * 0.5, 0.12))
    s["makeBomb"] = mx(thud(220, 90, 0.18, 0.8), place(blank(0.45), bell(mtof(84), 0.35) * 0.5, 0.1), sparkle(0.45, 4))
    s["makePixie"] = mx(filt(noise(0.35), "bp", (2000, 6000)) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 22 * tt(0.35)))) * env(0.35, 0.01, 0.2) * 0.4, sweep(1200, 2400, 0.25, "tri") * env(0.25, 0.01, 0.1) * 0.3)
    s["makePrism"] = verb(mx(arp([72, 76, 79, 83, 86, 91], 0.04, 0.6, glock), sparkle(0.8, 12)), 1.0, 0.3)
    # ---- specials going off
    s["rocket"] = mx(whoosh(0.45, 1500, 7000, 0.9), sweep(300, 2600, 0.35, "saw") * env(0.35, 0.002, 0.18) * 0.2, crunch(0.15, 2000, 9000, 0.06, 0.3))
    s["bomb"] = mx(boom(0.9, 1.0), sparkle(0.6, 6))
    s["pixie"] = mx(filt(noise(0.5), "bp", (1500, 5000)) * (0.5 + 0.5 * np.sin(2 * np.pi * 26 * tt(0.5))) * env(0.5, 0.02, 0.3) * 0.5, whoosh(0.5, 800, 3500, 0.5))
    s["pixieHit"] = mx(sweep(1400, 400, 0.12) * env(0.12, 0.001, 0.05) * 0.8, sparkle(0.4, 5))
    s["prism"] = verb(mx(sweep(300, 2400, 0.8, "tri") * adsr(0.8, 0.05, 0.3, 0.6, 0.3) * 0.3, *[tone(mtof(m), 0.9) * adsr(0.9, 0.1, 0.4, 0.5, 0.4) * 0.12 for m in (72, 79, 84, 88)], sparkle(0.9, 14)), 1.2, 0.35)
    s["cross"] = mx(s["rocket"], place(blank(0.6), s["rocket"] * 0.8, 0.05), thud(140, 50, 0.3, 0.5))
    s["megabomb"] = verb(mx(boom(1.6, 1.3), place(blank(1.8), boom(1.0, 0.7), 0.18), sparkle(1.2, 10)), 1.4, 0.3)
    s["wipe"] = verb(mx(sweep(80, 1600, 1.4, "saw") * adsr(1.4, 0.3, 0.6, 0.5, 0.5) * 0.15, boom(1.8, 1.2), chord([60, 64, 67, 72], 1.8, "tri", 3500) * 0.4, sparkle(1.6, 16)), 1.6, 0.35)
    s["convert"] = mx(*[place(blank(1.0), bell(mtof(84 + (i % 5) * 3), 0.2, 1.2) * 0.3, i * 0.06) for i in range(12)], sweep(400, 1800, 0.9, "tri") * adsr(0.9, 0.2, 0.3, 0.5, 0.3) * 0.15)
    # ---- obstacles
    s["jelly"] = mx(filt(sweep(240, 120, 0.18) * (1 + 0.4 * np.sin(2 * np.pi * 28 * tt(0.18))) * env(0.18, 0.005, 0.08), "lp", 1400), crunch(0.05, 400, 1800, 0.02, 0.3))
    s["frost"] = mx(crunch(0.12, 3000, 11000, 0.03, 0.8), *[place(blank(0.35), bell(RNG.uniform(2500, 5000), 0.18, 1.4) * 0.2, RNG.random() * 0.08) for _ in range(4)])
    s["frostBreak"] = mx(crunch(0.3, 2500, 12000, 0.08, 1.0), *[place(blank(0.7), bell(RNG.uniform(2200, 6000), 0.3, 1.4) * 0.22, RNG.random() * 0.3) for _ in range(10)])
    s["crate"] = mx(filt(noise(0.15), "bp", (180, 900)) * env(0.15, 0.001, 0.05) * 1.2, thud(200, 90, 0.12, 0.6))
    s["crateBreak"] = mx(s["crate"], crunch(0.35, 600, 5000, 0.12, 0.9), *[place(blank(0.5), crunch(0.04, 900, 4000, 0.01, 0.5), RNG.random() * 0.3) for _ in range(8)])
    s["choco"] = filt(mx(noise(0.22) * env(0.22, 0.005, 0.08), sweep(300, 90, 0.2) * env(0.2, 0.005, 0.08) * 0.8), "lp", 1500)
    s["chocoSpread"] = filt(mx(*[place(blank(0.6), sweep(180, 90, 0.12) * env(0.12, 0.01, 0.05), i * 0.1) for i in range(4)], noise(0.6) * env(0.6, 0.05, 0.2) * 0.2), "lp", 900)
    s["lockBreak"] = mx(crunch(0.05, 1500, 6000, 0.01, 1.0), sweep(900, 300, 0.25, "tri") * env(0.25, 0.001, 0.1) * 0.5)
    s["treatDrop"] = sweep(1800, 500, 0.4, "tri") * env(0.4, 0.01, 0.25) * 0.4
    s["treatLand"] = verb(arp([79, 84, 88, 91], 0.07, 0.4, marimba), 0.6, 0.2)
    # ---- targets, rounds and stages
    s["goalTick"] = bell(mtof(91), 0.18, 1.1) * 0.6
    s["goalDone"] = verb(mx(arp([84, 88, 91, 96], 0.07, 0.6), chord([72, 76, 79], 0.8, "tri", 3000) * 0.3), 0.8, 0.25)
    s["movesLow"] = mx(chip(88, 0.08), place(blank(0.5), chip(81, 0.08), 0.25))
    s["outOfMoves"] = filt(mx(*[place(blank(1.6), tone(mtof(m), 0.38, "saw") * (1 + 0.04 * np.sin(2 * np.pi * 6 * tt(0.38))) * adsr(0.38, 0.03, 0.1, 0.7, 0.1) * 0.4, i * 0.36) for i, m in enumerate((62, 61, 60, 59))]), "lp", 1800)
    s["roundClear"] = verb(mx(arp([72, 76, 79, 84, 88, 91, 96], 0.07, 0.6, marimba), place(blank(1.6), chord([72, 76, 79, 84], 0.9, "tri", 3500) * 0.35, 0.5), sparkle(1.4, 10)), 1.0, 0.25)
    fan = blank(3.2)
    for i, (ms, at, d) in enumerate((([60, 64, 67], 0.0, 0.25), ([62, 65, 69], 0.25, 0.25), ([64, 67, 72], 0.5, 0.4), ([67, 72, 76, 79], 0.95, 1.6))):
        place(fan, chord(ms, d, "saw", 2600) * 0.5, at)
    place(fan, arp([84, 88, 91, 96, 100], 0.06, 0.6), 0.95)
    place(fan, filt(noise(1.6), "hp", 6000) * adsr(1.6, 0.4, 0.4, 0.4, 0.8) * 0.18, 0.9)
    s["stageClear"] = verb(mx(fan, sparkle(3.0, 20)), 1.4, 0.3)
    s["stageStart"] = verb(mx(sweep(200, 1200, 0.6, "saw") * adsr(0.6, 0.3, 0.2, 0.4, 0.2) * 0.15, place(blank(1.6), chord([67, 71, 74, 79], 0.9, "saw", 3000) * 0.45, 0.5), place(blank(1.6), arp([79, 83, 86, 91], 0.05, 0.5), 0.5)), 1.0, 0.25)
    s["nextStage"] = verb(mx(whoosh(0.8, 500, 6000, 0.6), place(blank(1.6), arp([72, 79, 84, 88, 91], 0.06, 0.5), 0.4), sparkle(1.4, 12)), 1.0, 0.25)
    s["roundStart"] = mx(arp([79, 86], 0.09, 0.4, glock), sparkle(0.5, 3))
    s["rushRocket"] = mx(whoosh(0.22, 2000, 8000, 0.6), sweep(800, 3000, 0.18, "square") * env(0.18, 0.002, 0.08) * 0.08)
    s["star"] = sparkle(0.6, 8)
    # ---- bosses
    drum = lambda f=70, d=0.6: (sweep(f * 1.7, f, d) * env(d, 0.002, d * 0.3) + filt(noise(d), "bp", (80, 900)) * env(d, 0.001, 0.05) * 0.6)
    s["bossIntro"] = verb(mx(place(blank(2.4), drum(60), 0.0), place(blank(2.4), drum(55), 0.35), place(blank(2.4), drum(50, 0.9), 0.7), place(blank(2.4), chord([36, 43, 48], 1.4, "saw", 900) * 0.6, 0.7)), 1.5, 0.35)
    s["bossRoar"] = verb(mx(voice(140, 90, 1.1, "o", 1.0, 0.8), voice(210, 120, 1.1, "a", 0.5, 0.5), filt(noise(1.1), "lp", 700) * adsr(1.1, 0.1, 0.3, 0.6, 0.4) * 0.4), 1.2, 0.3)
    s["bossHit"] = mx(thud(180, 60, 0.25, 1.0), crunch(0.08, 1000, 6000, 0.02, 0.6))
    s["bossHurt"] = voice(420, 220, 0.35, "e", 0.9, 0.3)
    s["bossCast"] = verb(mx(sweep(200, 1800, 0.9, "saw") * adsr(0.9, 0.5, 0.2, 0.5, 0.2) * 0.25, filt(noise(0.9), "bp", (1500, 5000)) * adsr(0.9, 0.6, 0.2, 0.4, 0.2) * 0.3), 1.0, 0.3)
    s["bossAttack"] = mx(*[place(blank(1.0), mx(thud(160, 60, 0.2, 0.8), crunch(0.05, 1500, 6000, 0.02, 0.3)), i * 0.12) for i in range(4)])
    s["bossDown"] = verb(mx(voice(380, 90, 1.6, "o", 1.0, 0.6), place(blank(3.0), boom(1.4, 1.1), 0.9), place(blank(3.0), sparkle(1.6, 16), 1.0)), 1.6, 0.3)
    # ---- the rival
    s["rivalMove"] = mx(sweep(700, 1300, 0.1, "square") * env(0.1, 0.002, 0.05) * 0.18, place(blank(0.3), sweep(900, 1500, 0.08, "square") * env(0.08, 0.002, 0.04) * 0.15, 0.1))
    s["rivalTaunt"] = mx(voice(520, 560, 0.18, "e", 0.7, 0.2), place(blank(0.6), voice(440, 400, 0.25, "e", 0.7, 0.2), 0.22))
    s["duelWin"] = verb(mx(arp([72, 76, 79, 84, 88], 0.08, 0.6, marimba), place(blank(1.8), chord([72, 76, 79, 84], 1.0, "saw", 3000) * 0.4, 0.4)), 1.0, 0.25)
    s["duelLose"] = filt(mx(place(blank(1.2), tone(mtof(55), 0.4, "saw") * adsr(0.4, 0.02, 0.1, 0.7, 0.1) * 0.4, 0.0), place(blank(1.2), sweep(mtof(54), mtof(48), 0.7, "saw") * adsr(0.7, 0.02, 0.2, 0.6, 0.3) * 0.4, 0.38)), "lp", 1500)
    # ---- the cast
    s["cheer"] = mx(voice(600, 900, 0.32, "a", 1.0, 0.05), place(blank(0.5), sparkle(0.4, 4), 0.1))
    s["worry"] = mx(voice(520, 480, 0.15, "u", 0.8), place(blank(0.5), voice(460, 380, 0.22, "o", 0.8), 0.18))
    s["friendCheer"] = voice(800, 1150, 0.28, "i", 0.8, 0.05)
    # ---- ambience
    t3 = tt(3.0)
    s["birds"] = mx(*[place(blank(2.6), sweep(RNG.uniform(2500, 3500), RNG.uniform(3500, 4500), 0.07) * env(0.07, 0.005, 0.03) * 0.4, RNG.random() * 2.4) for _ in range(9)])
    s["breeze"] = filt(noise(3.0), "bp", (300, 1500)) * (0.4 + 0.4 * np.sin(2 * np.pi * 0.3 * t3)) * adsr(3.0, 1.0, 1, 1, 1.0) * 0.6
    s["chimes"] = mx(*[place(blank(2.6), bell(mtof(m), 1.2) * 0.3, i * 0.24 + RNG.random() * 0.05) for i, m in enumerate((86, 90, 93, 88, 95))])
    s["wind"] = filt(noise(3.0), "bp", (200, 1200)) * (0.5 + 0.5 * np.sin(2 * np.pi * 0.25 * t3)) * adsr(3.0, 1.0, 1, 1, 1.0)
    s["rattle"] = filt(noise(1.2), "bp", (3000, 9000)) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 30 * tt(1.2)))) * adsr(1.2, 0.05, 0.4, 0.6, 0.3) * 0.5
    s["hawk"] = verb(sweep(2400, 1600, 0.7, "saw") * adsr(0.7, 0.05, 0.2, 0.5, 0.3) * 0.15, 1.2, 0.4)
    s["snowWind"] = filt(noise(3.0), "bp", (500, 3000)) * (0.4 + 0.5 * np.sin(2 * np.pi * 0.2 * t3) ** 2) * adsr(3.0, 1.0, 1, 1, 1.0)
    s["bells"] = mx(*[place(blank(2.0), bell(RNG.uniform(3000, 4200), 0.2, 1.4) * 0.15, RNG.random() * 1.8) for _ in range(16)])
    s["frogs"] = mx(*[place(blank(2.4), voice(240, 200, 0.12, "o", 0.4, 0.6), RNG.random() * 2.2) for _ in range(6)])
    s["crickets"] = mx(*[place(blank(2.6), tone(4500, 0.05) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 60 * tt(0.05)))) * env(0.05, 0.005, 0.03) * 0.2, RNG.random() * 2.5) for _ in range(14)])
    s["bubbleGlug"] = mx(*[place(blank(2.0), sweep(RNG.uniform(300, 600), RNG.uniform(700, 1200), 0.06) * env(0.06, 0.003, 0.03) * 0.5, RNG.random() * 1.9) for _ in range(8)])
    s["cityHum"] = mx((tone(60, 3.0, "saw") * 0.12 + tone(120, 3.0) * 0.08) * adsr(3.0, 0.6, 1, 1, 0.6), place(blank(3.0), sweep(400, 1200, 0.3) * env(0.3, 0.05, 0.1) * 0.12, 1.4))
    s["rain"] = filt(noise(3.0), "bp", (1500, 8000)) * adsr(3.0, 0.6, 1, 1, 0.6) * 0.6 + mx(*[place(blank(3.0), crunch(0.02, 3000, 9000, 0.005, 0.3), RNG.random() * 2.95) for _ in range(40)])
    s["fizz"] = mx(filt(noise(2.0), "hp", 5000) * adsr(2.0, 0.1, 0.5, 0.6, 0.8) * 0.4, *[place(blank(2.0), crunch(0.01, 5000, 12000, 0.003, 0.4), RNG.random() * 1.95) for _ in range(60)])
    s["whale"] = verb(sweep(180, 260, 1.8, "tri") * adsr(1.8, 0.5, 0.4, 0.6, 0.6) * 0.3, 1.6, 0.5)
    s["waves"] = filt(noise(3.0), "lp", 700) * (0.25 + 0.75 * np.maximum(0, np.sin(2 * np.pi * 0.33 * t3)) ** 2) * adsr(3.0, 0.8, 1, 1, 0.8)
    s["owl"] = verb(mx(voice(420, 380, 0.25, "u", 0.6), place(blank(1.0), voice(400, 360, 0.4, "u", 0.6), 0.35)), 1.2, 0.4)
    s["bats"] = mx(*[place(blank(1.4), sweep(6000, 4000, 0.03) * env(0.03, 0.002, 0.015) * 0.3, RNG.random() * 1.35) for _ in range(10)])
    s["bell"] = verb(mx(bell(mtof(64), 2.0) * 0.4, place(blank(2.6), bell(mtof(64), 2.0) * 0.3, 0.6)), 1.4, 0.4)
    s["lava"] = filt(mx(*[place(blank(3.0), sweep(120, 60, 0.15) * env(0.15, 0.01, 0.07), RNG.random() * 2.8) for _ in range(10)], noise(3.0) * adsr(3.0, 0.5, 1, 1, 0.5) * 0.2), "lp", 700)
    s["rumble"] = filt(noise(3.0), "lp", 160) * adsr(3.0, 0.8, 1, 1, 1.0) * 1.2
    s["fire"] = mx(filt(noise(3.0), "lp", 600) * adsr(3.0, 0.5, 1, 1, 0.8) * 0.5, *[place(blank(3.0), crunch(0.03, 1000, 6000, 0.008, 0.4), RNG.random() * 2.9) for _ in range(30)])
    s["drip"] = verb(mx(*[place(blank(2.0), sweep(1800, 900, 0.05) * env(0.05, 0.001, 0.02) * 0.5, RNG.random() * 1.8) for _ in range(5)]), 0.9, 0.5)
    s["cave"] = filt(noise(3.0), "lp", 200) * adsr(3.0, 0.8, 1, 1, 0.8) * 0.8
    s["crystal"] = verb(mx(*[place(blank(2.4), bell(mtof(m), 1.4, 1.5) * 0.2, i * 0.3) for i, m in enumerate((88, 95, 91, 100))]), 1.4, 0.45)
    s["stream"] = filt(noise(3.0), "bp", (800, 4000)) * (0.6 + 0.4 * np.sin(2 * np.pi * 1.3 * t3) * np.sin(2 * np.pi * 0.7 * t3)) * adsr(3.0, 0.6, 1, 1, 0.6) * 0.5
    s["cosmic"] = verb(mx(sweep(600, 900, 2.0, "tri") * adsr(2.0, 0.6, 0.5, 0.6, 0.6) * 0.15, sweep(900, 700, 2.0, "tri") * adsr(2.0, 0.8, 0.5, 0.6, 0.6) * 0.12), 1.4, 0.5)
    return s


def write(name, y):
    y = np.asarray(y, dtype=np.float64)
    pk = np.max(np.abs(y)) or 1.0
    y = y / pk * 0.89
    fade = min(len(y), int(0.01 * SR)); y[-fade:] *= np.linspace(1, 0, fade)
    tmp = tempfile.NamedTemporaryFile(suffix=".wav", delete=False); tmp.close()
    with wave.open(tmp.name, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((y * 32767).astype(np.int16).tobytes())
    dst = os.path.join(OUT, f"sfx_sugar_{name}.mp3")
    subprocess.run([ffmpeg(), "-v", "error", "-y", "-i", tmp.name, "-ac", "1", "-ar", "44100", "-b:a", "96k", dst], check=True)
    os.remove(tmp.name)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    only = set(filter(None, os.environ.get("SUGAR_ONLY", "").split(",")))
    n = 0
    for k, y in S().items():
        if only and k not in only: continue
        write(k, y); n += 1
    print("wrote", n, "sounds to", OUT)
