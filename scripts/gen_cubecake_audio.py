"""Cubecake Merge sound effects, synthesised from scratch (numpy + scipy; no samples, all original): menu taps and
chimes, picking a candy up and setting it down, the gumball machine's ratcheting crank and the candy's bouncy drop, the
merge "bake" pop (the game pitches it up with every tier), four rising combo stingers, the fanfare for a brand-new
candy and the royal feast of two crown cakes, the magic whisk and the big spoon; ribbons snipping and gift boxes
bursting open, ice cracking and thawing, sour blobs splatting, popping and being thrown; gold stars and coins flying
to the counter; serving an order, the till, happy and grumpy customers and the shop's doorbell; the stage stingers,
out of sugar and the low-sugar warning; every gremlin's entrance, cackle, hits and fall; and each shop's ambience
(chatter, birds, waves and gulls, steam and machines, bubbling, rain, the city, a fire, bells, wind, chimes, lab beeps,
creaking timbers, a stream and the hum of space).

usage: python scripts/gen_cubecake_audio.py [out-dir]          (default: public/audio/arcade)
  Files: sfx_cubecake_<name>.mp3 (mono). Needs ffmpeg on PATH or the imageio-ffmpeg package. CUBE_ONLY=a,b writes those.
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
RNG = np.random.default_rng(20261203)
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
    s["tap"] = mx(tone(1400, 0.05) * env(0.05, 0.001, 0.015) * 0.5, crunch(0.03, 3000, 9000, 0.006, 0.3))
    s["open"] = arp([81, 88], 0.06, 0.3, marimba)
    s["close"] = arp([86, 79], 0.06, 0.3, marimba)
    s["buy"] = mx(arp([84, 88, 91, 96], 0.05, 0.4), sparkle(0.6, 6))
    s["coin"] = mx(bell(mtof(95), 0.35, 1.2) * 0.7, place(blank(0.45), bell(mtof(102), 0.3, 1.2) * 0.5, 0.05))
    s["nope"] = filt(mx(sweep(300, 270, 0.09, "square") * env(0.09, 0.002, 0.05) * 0.3, place(blank(0.3), sweep(230, 200, 0.12, "square") * env(0.12, 0.002, 0.07) * 0.3, 0.1)), "lp", 2000)
    # ---- the tray
    s["pick"] = mx(sweep(500, 1100, 0.08, "tri") * env(0.08, 0.002, 0.035) * 0.7, crunch(0.02, 2000, 7000, 0.004, 0.15))
    s["place"] = mx(thud(240, 110, 0.09, 0.7), sweep(900, 600, 0.06, "tri") * env(0.06, 0.001, 0.025) * 0.3, crunch(0.03, 900, 3500, 0.008, 0.15))
    cr = blank(0.5)
    for i in range(6): place(cr, mx(crunch(0.025, 1500, 6000, 0.006, 0.7), tone(1800 + i * 60, 0.02, "square") * env(0.02, 0.001, 0.008) * 0.15), i * 0.06)
    s["crank"] = mx(cr, place(blank(0.6), filt(sweep(140, 90, 0.2), "lp", 600) * env(0.2, 0.01, 0.08) * 0.5, 0.36))
    s["drop"] = mx(sweep(1200, 300, 0.22, "tri") * env(0.22, 0.003, 0.12) * 0.35, place(blank(0.6), thud(260, 120, 0.1, 0.8), 0.2), place(blank(0.6), thud(300, 150, 0.06, 0.35), 0.33), place(blank(0.6), thud(320, 170, 0.04, 0.15), 0.41))
    s["merge"] = verb(mx(sweep(260, 1300, 0.1, "tri") * env(0.1, 0.002, 0.05) * 0.6, place(blank(0.6), mx(sweep(1500, 420, 0.12) * env(0.12, 0.001, 0.05) * 0.8, crunch(0.03, 2500, 9000, 0.006, 0.35)), 0.08), place(blank(0.6), bell(mtof(91), 0.3, 1.2) * 0.3, 0.1)), 0.5, 0.15)
    base = [72, 76, 79, 84, 88, 91, 96]
    for k in range(1, 5):
        y = arp([n + k * 2 for n in base[: 3 + k]], 0.05, 0.45, glock)
        if k >= 2: y = mx(y, chord([60 + k * 2, 64 + k * 2, 67 + k * 2], 0.8, "tri", 3000) * 0.3)
        if k >= 3: y = mx(y, sparkle(1.0, 10))
        s[f"combo{k}"] = verb(y, 0.8, 0.22)
    fan = blank(2.2)
    place(fan, chord([67, 71, 74], 0.25, "saw", 2800) * 0.45, 0.0)
    place(fan, chord([69, 72, 76], 0.25, "saw", 2800) * 0.45, 0.18)
    place(fan, chord([72, 76, 79, 84], 1.2, "saw", 3200) * 0.5, 0.36)
    place(fan, arp([84, 88, 91, 96, 100], 0.05, 0.6), 0.36)
    s["newTier"] = verb(mx(fan, place(blank(2.2), sparkle(1.4, 16), 0.3), whoosh(0.4, 400, 4000, 0.4)), 1.2, 0.3)
    s["royal"] = verb(mx(fan, place(blank(3.4), arp([72, 76, 79, 84, 88, 91, 96, 100, 103], 0.06, 0.8, glock), 0.4), place(blank(3.4), chord([60, 67, 72, 76, 79], 1.8, "saw", 3000) * 0.5, 1.0), sparkle(3.0, 26), place(blank(3.4), boom(0.9, 0.5), 0.36)), 1.6, 0.32)
    s["whisk"] = mx(*[place(blank(0.8), whoosh(0.1, 1500, 6000, 0.5), i * 0.07) for i in range(6)], place(blank(0.8), sparkle(0.5, 8), 0.3), place(blank(0.8), bell(mtof(96), 0.4) * 0.4, 0.4))
    s["spoon"] = mx(whoosh(0.25, 600, 3000, 0.7), place(blank(0.6), mx(sweep(700, 250, 0.15) * env(0.15, 0.002, 0.06) * 0.7, filt(noise(0.12), "lp", 1800) * env(0.12, 0.003, 0.05) * 0.5), 0.18))
    # ---- obstacles
    s["ribbon"] = mx(crunch(0.03, 3000, 10000, 0.008, 0.8), place(blank(0.3), crunch(0.03, 2500, 9000, 0.008, 0.6), 0.06), place(blank(0.3), sweep(1600, 900, 0.1, "tri") * env(0.1, 0.002, 0.05) * 0.25, 0.08))
    s["unwrap"] = verb(mx(crunch(0.25, 1500, 9000, 0.07, 0.9), whoosh(0.3, 800, 5000, 0.5), place(blank(1.0), arp([79, 84, 88, 91], 0.05, 0.4, marimba), 0.12), place(blank(1.0), sparkle(0.7, 8), 0.15)), 0.8, 0.2)
    s["ice"] = mx(crunch(0.1, 3000, 11000, 0.025, 0.7), *[place(blank(0.35), bell(RNG.uniform(2500, 5200), 0.16, 1.4) * 0.2, RNG.random() * 0.07) for _ in range(4)])
    s["thaw"] = mx(crunch(0.3, 2500, 12000, 0.08, 0.9), *[place(blank(0.9), bell(RNG.uniform(2200, 6000), 0.3, 1.4) * 0.2, RNG.random() * 0.3) for _ in range(9)], place(blank(0.9), filt(noise(0.5), "bp", (800, 3000)) * adsr(0.5, 0.05, 0.2, 0.5, 0.3) * 0.25, 0.25))
    s["splat"] = filt(mx(noise(0.2) * env(0.2, 0.003, 0.06), sweep(320, 90, 0.18) * env(0.18, 0.003, 0.07) * 0.9), "lp", 1600)
    s["sourPop"] = mx(s["splat"] * 0.7, place(blank(0.5), sweep(500, 1400, 0.1, "tri") * env(0.1, 0.002, 0.05) * 0.5, 0.05), place(blank(0.5), sparkle(0.35, 4), 0.08))
    s["sourThrow"] = mx(whoosh(0.35, 400, 2500, 0.7), voice(300, 420, 0.18, "e", 0.35, 0.5))
    s["star"] = verb(mx(sparkle(0.7, 10), arp([88, 93, 96, 100], 0.05, 0.5, glock) * 0.8), 0.9, 0.3)
    s["starIn"] = mx(bell(mtof(100), 0.3, 1.3) * 0.5, sparkle(0.3, 3))
    # ---- the counter
    s["serve"] = mx(whoosh(0.2, 800, 3500, 0.6), place(blank(0.5), mx(thud(300, 160, 0.07, 0.5), bell(mtof(88), 0.25) * 0.3), 0.16))
    till = blank(0.9)
    place(till, crunch(0.04, 1500, 5000, 0.01, 0.5), 0.0)
    place(till, crunch(0.04, 1500, 5000, 0.01, 0.4), 0.08)
    place(till, mx(bell(mtof(96), 0.6, 1.1) * 0.6, bell(mtof(91), 0.6, 1.1) * 0.3), 0.16)
    s["pay"] = till
    s["cheer"] = mx(voice(560, 880, 0.3, "a", 1.0, 0.05), place(blank(0.6), voice(700, 980, 0.2, "i", 0.6, 0.05), 0.2))
    s["huff"] = mx(voice(330, 240, 0.32, "o", 0.9, 0.35), filt(noise(0.3), "bp", (400, 1800)) * env(0.3, 0.02, 0.1) * 0.3)
    s["doorbell"] = verb(mx(bell(mtof(88), 0.9) * 0.5, place(blank(1.4), bell(mtof(84), 1.0) * 0.45, 0.22)), 1.0, 0.3)
    # ---- stages
    s["stageStart"] = verb(mx(sweep(200, 1200, 0.6, "saw") * adsr(0.6, 0.3, 0.2, 0.4, 0.2) * 0.12, place(blank(1.8), chord([69, 72, 76, 81], 0.9, "saw", 3000) * 0.45, 0.5), place(blank(1.8), arp([81, 84, 88, 93], 0.05, 0.5, marimba), 0.5), place(blank(1.8), bell(mtof(88), 0.9) * 0.3, 0.05)), 1.0, 0.25)
    s["nextStage"] = verb(mx(whoosh(0.8, 500, 6000, 0.6), place(blank(1.8), arp([72, 79, 84, 88, 91, 96], 0.06, 0.5, marimba), 0.35), place(blank(1.8), chord([72, 76, 79], 0.9, "tri", 3200) * 0.35, 0.5), sparkle(1.5, 12)), 1.0, 0.25)
    fan2 = blank(3.4)
    for ms, at, d in (([60, 64, 67], 0.0, 0.22), ([62, 65, 69], 0.22, 0.22), ([64, 67, 72], 0.44, 0.22), ([65, 69, 72], 0.66, 0.3), ([67, 72, 76, 79], 1.0, 1.8)):
        place(fan2, chord(ms, d, "saw", 2800) * 0.5, at)
    place(fan2, arp([84, 88, 91, 96, 100], 0.06, 0.6, glock), 1.0)
    place(fan2, filt(noise(1.6), "hp", 6000) * adsr(1.6, 0.4, 0.4, 0.4, 0.8) * 0.16, 0.95)
    s["stageClear"] = verb(mx(fan2, sparkle(3.2, 22)), 1.4, 0.3)
    s["fail"] = filt(mx(*[place(blank(1.7), tone(mtof(m), 0.38, "saw") * (1 + 0.04 * np.sin(2 * np.pi * 6 * tt(0.38))) * adsr(0.38, 0.03, 0.1, 0.7, 0.1) * 0.4, i * 0.36) for i, m in enumerate((64, 63, 62, 61))]), "lp", 1800)
    s["sugarLow"] = mx(chip(86, 0.08), place(blank(0.6), chip(79, 0.08), 0.22), place(blank(0.6), chip(86, 0.08), 0.44))
    s["goal"] = verb(mx(arp([84, 88, 91, 96], 0.07, 0.6), chord([72, 76, 79], 0.8, "tri", 3000) * 0.3), 0.8, 0.25)
    # ---- the gremlins
    def drum(f=70, d=0.6): return sweep(f * 1.7, f, d) * env(d, 0.002, d * 0.3) + filt(noise(d), "bp", (80, 900)) * env(d, 0.001, 0.05) * 0.6
    s["bossIntro"] = verb(mx(place(blank(2.6), drum(62), 0.0), place(blank(2.6), drum(57), 0.3), place(blank(2.6), drum(52, 0.9), 0.6), place(blank(2.6), chord([38, 45, 50], 1.5, "saw", 900) * 0.6, 0.6), place(blank(2.6), sweep(900, 300, 1.2, "tri") * adsr(1.2, 0.05, 0.4, 0.5, 0.5) * 0.15, 0.7)), 1.5, 0.35)
    laugh = blank(1.3)
    for i in range(5): place(laugh, voice(360 - i * 20, 300 - i * 20, 0.14, "a", 0.9, 0.55), i * 0.2)
    s["bossLaugh"] = verb(laugh, 1.0, 0.3)
    s["bossHit"] = mx(thud(200, 70, 0.22, 1.0), crunch(0.07, 1000, 6000, 0.02, 0.5), place(blank(0.5), voice(480, 300, 0.18, "e", 0.45, 0.4), 0.05))
    s["bossDown"] = verb(mx(voice(420, 90, 1.5, "o", 1.0, 0.6), place(blank(3.0), boom(1.2, 1.0), 0.8), place(blank(3.0), sparkle(1.6, 18), 0.9), place(blank(3.0), arp([72, 76, 79, 84, 88], 0.07, 0.6, marimba), 1.0)), 1.6, 0.3)
    # ---- ambience
    t3 = tt(3.0)
    s["chatter"] = filt(mx(*[place(blank(3.0), voice(RNG.uniform(180, 320), RNG.uniform(160, 300), RNG.uniform(0.12, 0.3), "aeiou"[int(RNG.integers(5))], 0.25, 0.1), RNG.random() * 2.7) for _ in range(22)]), "lp", 2200) * adsr(3.0, 0.5, 1, 1, 0.6)
    s["birds"] = mx(*[place(blank(2.6), sweep(RNG.uniform(2500, 3500), RNG.uniform(3500, 4500), 0.07) * env(0.07, 0.005, 0.03) * 0.4, RNG.random() * 2.4) for _ in range(9)])
    s["waves"] = filt(noise(3.0), "lp", 700) * (0.25 + 0.75 * np.maximum(0, np.sin(2 * np.pi * 0.33 * t3)) ** 2) * adsr(3.0, 0.8, 1, 1, 0.8)
    s["gulls"] = verb(mx(*[place(blank(2.4), sweep(RNG.uniform(1500, 1900), RNG.uniform(900, 1200), 0.22, "saw") * adsr(0.22, 0.02, 0.1, 0.5, 0.08) * 0.12, at) for at in (0.1, 0.45, 1.3)]), 1.0, 0.4)
    s["steam"] = mx(filt(noise(1.6), "hp", 3000) * adsr(1.6, 0.05, 0.4, 0.7, 0.6) * 0.5, place(blank(2.2), filt(noise(0.6), "hp", 4000) * adsr(0.6, 0.02, 0.2, 0.5, 0.3) * 0.3, 1.5))
    mach = blank(3.0)
    for i in range(12): place(mach, mx(crunch(0.04, 600, 3000, 0.012, 0.5), thud(140, 80, 0.06, 0.3)), i * 0.25)
    s["machines"] = mx(mach, (tone(55, 3.0, "saw") * 0.06 + tone(110, 3.0) * 0.04) * adsr(3.0, 0.4, 1, 1, 0.4))
    s["bubble"] = mx(*[place(blank(2.2), sweep(RNG.uniform(250, 500), RNG.uniform(600, 1100), 0.07) * env(0.07, 0.003, 0.03) * 0.5, RNG.random() * 2.1) for _ in range(12)])
    s["rain"] = filt(noise(3.0), "bp", (1500, 8000)) * adsr(3.0, 0.6, 1, 1, 0.6) * 0.6 + mx(*[place(blank(3.0), crunch(0.02, 3000, 9000, 0.005, 0.3), RNG.random() * 2.95) for _ in range(40)])
    s["city"] = mx((tone(60, 3.0, "saw") * 0.1 + tone(120, 3.0) * 0.06) * adsr(3.0, 0.6, 1, 1, 0.6), filt(noise(3.0), "lp", 500) * adsr(3.0, 0.6, 1, 1, 0.6) * 0.3, place(blank(3.0), mx(tone(660, 0.18, "square"), tone(830, 0.18, "square")) * env(0.18, 0.01, 0.1) * 0.04, 1.6))
    s["fire"] = mx(filt(noise(3.0), "lp", 600) * adsr(3.0, 0.5, 1, 1, 0.8) * 0.5, *[place(blank(3.0), crunch(0.03, 1000, 6000, 0.008, 0.4), RNG.random() * 2.9) for _ in range(30)])
    s["bells"] = mx(*[place(blank(2.0), bell(RNG.uniform(3000, 4200), 0.2, 1.4) * 0.15, RNG.random() * 1.8) for _ in range(16)])
    s["wind"] = filt(noise(3.0), "bp", (200, 1200)) * (0.5 + 0.5 * np.sin(2 * np.pi * 0.25 * t3)) * adsr(3.0, 1.0, 1, 1, 1.0)
    s["chimes"] = mx(*[place(blank(2.6), bell(mtof(m), 1.2) * 0.3, i * 0.24 + RNG.random() * 0.05) for i, m in enumerate((86, 90, 93, 88, 95))])
    s["beeps"] = mx(*[place(blank(2.4), chip(int(RNG.integers(84, 100)), 0.06, "square") * 0.25, i * 0.18 + RNG.random() * 0.05) for i in range(10)])
    s["creak"] = verb(mx(filt(sweep(180, 260, 0.6, "saw") * (0.6 + 0.4 * np.sign(np.sin(2 * np.pi * 35 * tt(0.6)))) * adsr(0.6, 0.1, 0.2, 0.6, 0.2), "bp", (300, 1600)) * 0.35, place(blank(2.0), filt(sweep(240, 170, 0.5, "saw"), "bp", (300, 1400)) * adsr(0.5, 0.08, 0.2, 0.6, 0.2) * 0.25, 1.0)), 0.8, 0.3)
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
    dst = os.path.join(OUT, f"sfx_cubecake_{name}.mp3")
    subprocess.run([ffmpeg(), "-v", "error", "-y", "-i", tmp.name, "-ac", "1", "-ar", "44100", "-b:a", "96k", dst], check=True)
    os.remove(tmp.name)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    only = set(filter(None, os.environ.get("CUBE_ONLY", "").split(",")))
    n = 0
    for k, y in S().items():
        if only and k not in only: continue
        write(k, y); n += 1
    print("wrote", n, "sounds to", OUT)
