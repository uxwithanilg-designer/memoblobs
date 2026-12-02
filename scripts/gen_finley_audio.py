"""Finley's Reef Rescue sound effects, synthesised from scratch (numpy + scipy; no samples, all original): menus, golden
pins sliding out (and a stuck one), water pouring, splashing and filling, lava pouring and hissing into stone, green ooze
glugging, fizzing and spoiling water, burns, poison, bombs and fuses, shark chomps, snaps and bites, a stranded fish
flopping, piranhas, an eel's zap, pearls, coins and gold, pipe tiles clicking round (and a bolted one), water rushing
through pipes and the pool filling, the riddle items whooshing and every outcome (smash, pop, snip, a lullaby, a toot, a
pinch, a cannon, a plug, a drain, an unlock, a boing, cracking ice, a sizzle, a glow, feathers, munching, a stuck clunk),
Finley's happy and scared voices, "oops", the room-cleared and stage-cleared fanfares, the next-stage and stage-start
stings, a swim, a hint chime, the bosses (entrance, roar, hit, defeat) and each sea's ambience.

usage: python scripts/gen_finley_audio.py [out-dir]          (default: public/audio/arcade)
  Files: sfx_fin_<name>.mp3 (mono). Needs ffmpeg on PATH or the imageio-ffmpeg package. FIN_ONLY=a,b writes those.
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
def mallet(m, d=0.5, bright=1.0):
    """a marimba-ish note: the reef's signature voice"""
    f = mtof(m); t = tt(d)
    y = np.sin(2 * np.pi * f * t) * np.exp(-t / (d * 0.35)) + 0.35 * bright * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t / 0.03) + 0.15 * bright * np.sin(2 * np.pi * f * 10 * t) * np.exp(-t / 0.008)
    return y * np.minimum(1, t / 0.002)
def pluck(m, d=0.6, bright=4000):
    f = mtof(m); t = tt(d)
    y = sum((0.6 ** k) * np.sin(2 * np.pi * f * (k + 1) * t + k) for k in range(6)) * np.exp(-t / (d * 0.3))
    return filt(y, "lp", bright)
def thud(f0=110, f1=40, d=0.3, g=1.0): return sweep(f0, f1, d) * env(d, 0.002, d * 0.35) * g
def whoosh(d, lo, hi, g=1.0, up=True):
    y = noise(d); n = 8; out = np.zeros_like(y); seg = len(y) // n
    for i in range(n):
        k = i / (n - 1); f = lo + (hi - lo) * (k if up else 1 - k)
        out[i * seg:(i + 1) * seg] = filt(y, "bp", (f * 0.6, f * 1.6))[i * seg:(i + 1) * seg]
    return out * np.sin(np.pi * np.linspace(0, 1, len(out))) ** 1.5 * g
def crunch(d, lo, hi, dec, g=1.0): return filt(noise(d), "bp", (lo, hi)) * env(d, 0.001, dec) * g
def explosion(d=1.0, g=1.0):
    return mx(thud(90, 30, d * 0.6, 1.4 * g), filt(noise(d), "lp", 1400) * env(d, 0.003, d * 0.35) * g, filt(noise(d), "bp", (1500, 6000)) * env(d, 0.001, 0.08) * 0.4 * g)
def voice(f0, f1, d, vowel="a", g=1.0, grit=0.0):
    src = sweep(f0, f1, d, "saw") + grit * noise(d) * 0.4
    F = {"a": (800, 1200), "o": (450, 800), "e": (500, 1800), "u": (325, 700), "i": (300, 2300)}[vowel]
    y = filt(src, "bp", (F[0] * 0.7, F[0] * 1.3)) + 0.6 * filt(src, "bp", (F[1] * 0.8, F[1] * 1.2))
    return y * adsr(d, 0.02, 0.1, 0.7, 0.08) * g
def blip(f0, f1, d, g=1.0):
    """a single water bubble: a fast rising sine 'plip'"""
    return sweep(f0, f1, d) * env(d, 0.002, d * 0.4) * g
def bubbles(d, n, lo=500, hi=1600, g=0.4):
    y = blank(d)
    for _ in range(n):
        f = lo + RNG.random() * (hi - lo); dd = 0.03 + RNG.random() * 0.05
        place(y, blip(f, f * (1.6 + RNG.random()), dd, g * (0.5 + RNG.random() * 0.5)), RNG.random() * max(0.01, d - dd))
    return y
def stream(d, lo=400, hi=4000, g=1.0):
    """pouring water: band noise with a gurgle"""
    t = tt(d)
    y = filt(noise(d), "bp", (lo, hi)) * (0.7 + 0.3 * np.sin(2 * np.pi * 9 * t + 3 * np.sin(2 * np.pi * 2.3 * t)))
    return mx(y * adsr(d, 0.04, 0.3, 0.8, 0.2) * g, bubbles(d, int(d * 18), 300, 1100, 0.35 * g))
def chord(ms, d, f=mallet, step=0.0, g=1.0):
    y = blank(d + step * len(ms))
    for i, m in enumerate(ms): place(y, f(m, d) * g, i * step)
    return y
def fanfare(notes, step, d, g=1.0, f=mallet):
    y = blank(step * len(notes) + d)
    for i, m in enumerate(notes): place(y, f(m, d) * g, i * step)
    return y
def lp_noise_bed(d, f, g=1.0): return filt(noise(d), "lp", f) * adsr(d, 0.6, 1, 1, 0.6) * g


def S():
    s = {}
    # ---- menus
    s["tap"] = mx(blip(900, 1500, 0.06, 0.6), crunch(0.02, 2500, 8000, 0.005, 0.2))
    s["open"] = mx(blip(500, 1100, 0.12, 0.5), place(blank(0.25), blip(800, 1600, 0.1, 0.4), 0.06))
    s["buy"] = verb(mx(fanfare([76, 79, 84], 0.07, 0.4, 0.6), place(blank(0.7), bell(mtof(96), 0.4) * 0.3, 0.2)), 0.6, 0.2)
    s["equip"] = verb(mx(chord([72, 76, 79], 0.5, step=0.04, g=0.5), bubbles(0.4, 6, 700, 1600, 0.3)), 0.5, 0.2)
    # ---- pins
    s["pin"] = mx(whoosh(0.22, 1800, 5000, 0.5), sweep(1400, 2600, 0.12, "tri") * env(0.12, 0.002, 0.05) * 0.35, place(blank(0.3), crunch(0.04, 1500, 5000, 0.012, 0.6), 0.0), place(blank(0.3), bell(mtof(91), 0.2) * 0.2, 0.08))
    s["pinStuck"] = mx(thud(180, 120, 0.12, 0.8), crunch(0.06, 400, 1800, 0.02, 0.6), place(blank(0.3), thud(170, 110, 0.1, 0.5), 0.12))
    # ---- liquids
    s["pour"] = stream(1.0, 500, 4500, 0.9)
    s["splash"] = mx(filt(noise(0.6), "bp", (600, 6000)) * env(0.6, 0.003, 0.12), thud(160, 60, 0.25, 0.6), bubbles(0.6, 14, 500, 1800, 0.45))
    s["fill"] = mx(stream(1.2, 300, 2500, 0.6), sweep(220, 700, 1.2, "sine") * adsr(1.2, 0.1, 0.4, 0.6, 0.2) * 0.12)
    s["lavaPour"] = mx(filt(noise(1.0), "lp", 600) * adsr(1.0, 0.05, 0.3, 0.8, 0.2), *[place(blank(1.0), crunch(0.03, 1500, 7000, 0.01, 0.35), RNG.random() * 0.95) for _ in range(18)], thud(80, 40, 0.8, 0.3))
    s["hiss"] = mx(filt(noise(1.1), "hp", 3000) * adsr(1.1, 0.02, 0.4, 0.5, 0.4), filt(noise(1.1), "bp", (800, 3000)) * env(1.1, 0.01, 0.3) * 0.4, bubbles(0.9, 12, 400, 1200, 0.3))
    s["stone"] = mx(thud(140, 50, 0.35, 1.0), crunch(0.3, 200, 2500, 0.08, 0.8), *[place(blank(0.6), crunch(0.04, 800, 4000, 0.015, 0.35), 0.08 + RNG.random() * 0.4) for _ in range(5)])
    s["oozePour"] = mx(stream(0.9, 200, 1500, 0.7), *[place(blank(0.9), voice(160 + RNG.random() * 60, 120, 0.09, "o", 0.25, 0.3), RNG.random() * 0.8) for _ in range(5)])
    s["bubble"] = bubbles(0.4, 7, 500, 1500, 0.6)
    s["fizz"] = mx(filt(noise(0.9), "hp", 4000) * adsr(0.9, 0.01, 0.3, 0.4, 0.3) * 0.8, *[place(blank(0.9), blip(2000 + RNG.random() * 2000, 4000, 0.02, 0.2), RNG.random() * 0.85) for _ in range(30)])
    s["spoil"] = mx(sweep(400, 150, 0.6, "tri") * env(0.6, 0.02, 0.25) * 0.4, *[place(blank(0.7), voice(140, 110, 0.12, "u", 0.3, 0.4), i * 0.15) for i in range(3)])
    # ---- dangers
    s["burn"] = mx(filt(noise(0.9), "bp", (1500, 7000)) * adsr(0.9, 0.01, 0.3, 0.5, 0.3), *[place(blank(0.9), crunch(0.02, 2000, 8000, 0.006, 0.5), RNG.random() * 0.8) for _ in range(20)], voice(900, 1500, 0.25, "i", 0.25))
    s["poison"] = mx(sweep(600, 180, 0.7, "saw") * env(0.7, 0.01, 0.3) * 0.15, bubbles(0.7, 10, 200, 600, 0.4), voice(500, 300, 0.4, "u", 0.3, 0.3))
    s["boom"] = verb(explosion(1.2, 1.0), 1.0, 0.25)
    s["fuse"] = mx(filt(noise(1.0), "hp", 5000) * adsr(1.0, 0.02, 1, 1, 0.1) * 0.5, *[place(blank(1.0), crunch(0.015, 3000, 9000, 0.004, 0.4), RNG.random() * 0.95) for _ in range(30)])
    s["chomp"] = mx(crunch(0.08, 300, 3000, 0.025, 1.0), thud(200, 80, 0.15, 0.8), place(blank(0.4), crunch(0.08, 300, 3000, 0.025, 0.9), 0.16), place(blank(0.4), thud(190, 70, 0.15, 0.6), 0.16))
    s["snap"] = mx(crunch(0.05, 1500, 6000, 0.012, 1.0), thud(300, 120, 0.08, 0.6))
    s["bite"] = mx(crunch(0.06, 500, 4000, 0.015, 1.0), thud(180, 90, 0.1, 0.5))
    s["strand"] = mx(*[place(blank(0.9), mx(thud(260, 180, 0.08, 0.6), crunch(0.04, 800, 3500, 0.012, 0.4)), i * 0.18) for i in range(4)])
    s["piranha"] = mx(*[place(blank(0.6), crunch(0.04, 1500, 6000, 0.01, 0.8), i * 0.07 + RNG.random() * 0.02) for i in range(7)])
    s["zap"] = mx(sweep(2000, 300, 0.4, "square") * env(0.4, 0.002, 0.15) * 0.3, filt(noise(0.4), "hp", 2500) * env(0.4, 0.001, 0.1) * (0.6 + 0.4 * np.sign(np.sin(2 * np.pi * 60 * tt(0.4)))))
    # ---- treasure
    s["pearl"] = verb(mx(bell(mtof(93), 0.6) * 0.5, place(blank(0.8), bell(mtof(100), 0.5) * 0.3, 0.07)), 0.5, 0.25)
    s["coin"] = mx(bell(mtof(96), 0.25) * 0.5, place(blank(0.35), bell(mtof(100), 0.25) * 0.4, 0.05))
    s["gold"] = verb(mx(*[place(blank(0.8), bell(mtof(88 + i * 3), 0.35) * 0.3, i * 0.05) for i in range(5)]), 0.6, 0.3)
    # ---- pipes
    s["rotate"] = mx(crunch(0.05, 800, 4000, 0.012, 0.9), thud(260, 160, 0.06, 0.4), place(blank(0.15), crunch(0.03, 1500, 6000, 0.008, 0.5), 0.06))
    s["rotateBolt"] = mx(thud(220, 160, 0.1, 0.8), bell(mtof(74), 0.3, 0.6) * 0.25, crunch(0.05, 600, 2400, 0.02, 0.5))
    s["flow"] = mx(stream(0.6, 600, 3500, 0.7), sweep(400, 900, 0.6) * adsr(0.6, 0.05, 0.2, 0.5, 0.2) * 0.12)
    s["flowDone"] = verb(mx(stream(1.4, 300, 3000, 0.6), place(blank(1.6), fanfare([72, 76, 79, 84], 0.09, 0.45, 0.6), 0.25)), 0.8, 0.25)
    s["eelWake"] = mx(s["zap"] * 0.9, place(blank(0.9), voice(200, 120, 0.4, "o", 0.6, 0.7), 0.1))
    s["noMoves"] = mx(chord([60, 56], 0.6, f=pluck, step=0.18, g=0.6), thud(120, 70, 0.4, 0.4))
    # ---- riddle items and outcomes
    s["whoosh"] = whoosh(0.4, 600, 3500, 0.8)
    s["smash"] = mx(crunch(0.4, 1500, 9000, 0.1, 1.0), *[place(blank(0.7), bell(3000 + RNG.random() * 4000, 0.25, 1.6) * 0.15, RNG.random() * 0.3) for _ in range(8)], thud(150, 60, 0.2, 0.6))
    s["pop"] = mx(blip(300, 1400, 0.08, 1.0), crunch(0.03, 1500, 6000, 0.008, 0.4))
    s["snip"] = mx(crunch(0.03, 3000, 9000, 0.006, 0.9), place(blank(0.2), crunch(0.03, 3000, 9000, 0.006, 0.8), 0.09))
    s["lullaby"] = verb(fanfare([79, 76, 72, 74, 76, 72], 0.22, 0.7, 0.45, f=lambda m, d: bell(mtof(m), d, 0.5)), 1.2, 0.35)
    s["toot"] = mx(tone(mtof(60), 0.35, "square") * adsr(0.35, 0.02, 0.1, 0.7, 0.08) * 0.3, place(blank(0.7), tone(mtof(67), 0.3, "square") * adsr(0.3, 0.02, 0.1, 0.7, 0.08) * 0.3, 0.3))
    s["pinch"] = mx(crunch(0.05, 1000, 5000, 0.015, 0.9), voice(700, 1300, 0.2, "i", 0.4))
    s["cannon"] = verb(mx(explosion(0.9, 1.0), whoosh(0.5, 400, 2000, 0.5, up=False)), 1.0, 0.25)
    s["plug"] = mx(blip(200, 700, 0.12, 1.0), thud(200, 90, 0.12, 0.5))
    s["drain"] = mx(stream(1.0, 200, 1800, 0.7), sweep(500, 120, 1.0) * adsr(1.0, 0.05, 0.5, 0.6, 0.3) * 0.2)
    s["unlock"] = mx(crunch(0.04, 1500, 6000, 0.01, 0.8), place(blank(0.5), crunch(0.05, 800, 4000, 0.015, 0.8), 0.12), place(blank(0.6), bell(mtof(84), 0.4) * 0.3, 0.2))
    s["boing"] = sweep(180, 520, 0.4, "sine") * (1 + 0.5 * np.sin(2 * np.pi * 22 * tt(0.4))) * env(0.4, 0.005, 0.18) * 0.8
    s["crack"] = mx(crunch(0.15, 2000, 9000, 0.03, 1.0), *[place(blank(0.6), crunch(0.04, 1500, 8000, 0.01, 0.5), 0.1 + i * 0.08) for i in range(4)])
    s["sizzle"] = mx(filt(noise(0.8), "hp", 3500) * adsr(0.8, 0.01, 0.3, 0.5, 0.3), *[place(blank(0.8), crunch(0.015, 3000, 9000, 0.004, 0.4), RNG.random() * 0.75) for _ in range(25)])
    s["glow"] = verb(mx(sweep(600, 1200, 0.8, "tri") * adsr(0.8, 0.2, 0.3, 0.6, 0.3) * 0.2, *[place(blank(1.0), bell(mtof(84 + i * 4), 0.6) * 0.18, i * 0.12) for i in range(4)]), 1.0, 0.35)
    s["feathers"] = mx(whoosh(0.5, 800, 3000, 0.6), *[place(blank(0.8), voice(1600, 1900, 0.06, "i", 0.3), 0.1 + i * 0.1) for i in range(3)])
    s["munch"] = mx(*[place(blank(0.7), crunch(0.05, 500, 3500, 0.015, 0.7), i * 0.12) for i in range(5)])
    s["stuck"] = mx(thud(150, 100, 0.2, 0.9), crunch(0.1, 300, 1500, 0.04, 0.5), place(blank(0.5), sweep(300, 200, 0.25, "tri") * env(0.25, 0.01, 0.1) * 0.3, 0.12))
    # ---- Finley and the flow
    s["happy"] = mx(voice(520, 880, 0.14, "i", 0.7), place(blank(0.45), voice(700, 1050, 0.18, "e", 0.7), 0.15), bubbles(0.45, 5, 900, 2000, 0.3))
    s["cheer"] = verb(mx(*[place(blank(0.9), voice(500 + RNG.random() * 400, 900 + RNG.random() * 300, 0.3, "a", 0.3), RNG.random() * 0.3) for _ in range(5)]), 0.8, 0.3)
    s["scared"] = mx(voice(900, 1300, 0.12, "i", 0.6), place(blank(0.4), voice(1200, 700, 0.2, "e", 0.6), 0.12))
    s["oops"] = mx(chord([67, 63], 0.5, f=mallet, step=0.15, g=0.6), place(blank(0.8), sweep(330, 220, 0.35, "tri") * env(0.35, 0.01, 0.2) * 0.25, 0.3))
    s["fail"] = verb(mx(fanfare([67, 66, 65, 64], 0.16, 0.5, 0.55, f=pluck), thud(110, 60, 0.4, 0.3)), 0.8, 0.25)
    s["win"] = verb(fanfare([72, 76, 79, 84, 88], 0.08, 0.55, 0.6), 0.8, 0.25)
    s["roomClear"] = verb(mx(fanfare([72, 76, 79, 84], 0.09, 0.6, 0.6), place(blank(1.4), chord([72, 76, 79, 84], 0.9, g=0.35), 0.38), place(blank(1.4), bubbles(0.8, 10, 800, 2200, 0.35), 0.2)), 1.0, 0.3)
    s["stageClear"] = verb(mx(fanfare([67, 72, 76, 79, 76, 79, 84], 0.12, 0.7, 0.6), place(blank(2.6), chord([60, 67, 72, 76, 79, 84], 1.6, g=0.35), 0.86), place(blank(2.6), bell(mtof(96), 1.2) * 0.25, 0.9), place(blank(2.6), bubbles(1.5, 24, 700, 2400, 0.3), 0.6)), 1.4, 0.32)
    s["nextStage"] = verb(mx(whoosh(0.6, 400, 3000, 0.5), place(blank(1.4), fanfare([72, 79, 84], 0.1, 0.6, 0.55), 0.3), place(blank(1.4), bubbles(0.8, 12, 600, 2000, 0.3), 0.1)), 1.0, 0.3)
    s["stageStart"] = verb(mx(thud(90, 50, 0.5, 0.6), place(blank(1.6), fanfare([67, 72, 74, 79], 0.12, 0.6, 0.5), 0.15), place(blank(1.6), bubbles(1.0, 14, 500, 1800, 0.3), 0.0)), 1.0, 0.3)
    s["swim"] = mx(whoosh(0.7, 300, 1400, 0.6), bubbles(0.7, 10, 500, 1500, 0.35))
    s["hint"] = verb(mx(bell(mtof(88), 0.6) * 0.4, place(blank(0.8), bell(mtof(95), 0.6) * 0.3, 0.1), sweep(800, 1600, 0.3, "tri") * env(0.3, 0.05, 0.1) * 0.1), 0.8, 0.35)
    # ---- bosses
    s["bossIntro"] = verb(mx(thud(70, 35, 1.2, 1.2), filt(noise(2.0), "lp", 300) * adsr(2.0, 0.3, 0.6, 0.5, 0.8) * 0.6, place(blank(2.2), voice(120, 70, 1.0, "o", 0.8, 0.8), 0.4), place(blank(2.2), chord([48, 51, 54], 1.2, f=pluck, g=0.4), 0.2)), 1.6, 0.35)
    s["bossRoar"] = verb(mx(voice(160, 90, 1.0, "a", 0.9, 0.9), filt(noise(1.0), "lp", 700) * adsr(1.0, 0.1, 0.4, 0.6, 0.3) * 0.4), 1.2, 0.3)
    s["bossHit"] = mx(explosion(0.6, 0.8), place(blank(1.0), voice(220, 120, 0.45, "o", 0.6, 0.7), 0.12))
    s["bossDown"] = verb(mx(voice(200, 60, 1.4, "o", 0.8, 0.8), explosion(1.0, 0.7), place(blank(2.4), fanfare([72, 76, 79, 84, 88], 0.1, 0.7, 0.5), 1.0)), 1.4, 0.3)
    # ---- each sea's ambience (2–3 s, played now and then, panned)
    t3 = tt(3.0)
    s["bubbles"] = bubbles(2.4, 16, 300, 1400, 0.4)
    s["whale"] = verb(mx(sweep(260, 520, 1.2, "tri") * adsr(1.2, 0.3, 0.4, 0.7, 0.4) * 0.4, place(blank(2.8), sweep(480, 300, 1.2, "tri") * adsr(1.2, 0.3, 0.4, 0.7, 0.4) * 0.35, 1.3)), 1.8, 0.5)
    s["reef"] = mx(*[place(blank(2.6), crunch(0.012, 2500, 9000, 0.003, 0.3), RNG.random() * 2.5) for _ in range(40)], bubbles(2.6, 5, 500, 1200, 0.2))
    s["creak"] = verb(mx(sweep(140, 210, 0.9, "saw") * (0.6 + 0.4 * np.sin(2 * np.pi * 30 * tt(0.9))) * adsr(0.9, 0.2, 0.3, 0.6, 0.3) * 0.25, place(blank(2.0), sweep(200, 150, 0.7, "saw") * adsr(0.7, 0.2, 0.3, 0.6, 0.2) * 0.2, 1.1)), 1.2, 0.4)
    s["bell"] = verb(mx(bell(mtof(62), 2.0) * 0.4, place(blank(2.6), bell(mtof(62), 2.0) * 0.25, 0.9)), 1.6, 0.5)
    s["ice"] = verb(mx(*[place(blank(2.4), bell(2500 + RNG.random() * 3000, 0.5, 1.4) * 0.18, RNG.random() * 2.0) for _ in range(6)], crunch(0.2, 1500, 7000, 0.05, 0.3)), 1.4, 0.45)
    s["rumble"] = mx(filt(noise(3.0), "lp", 120) * adsr(3.0, 0.8, 1, 1, 0.8) * 1.2, *[place(blank(3.0), crunch(0.03, 1000, 6000, 0.01, 0.25), RNG.random() * 2.9) for _ in range(12)])
    s["hiss2"] = mx(filt(noise(2.4), "bp", (2000, 8000)) * adsr(2.4, 0.4, 1, 0.8, 0.6) * 0.5, bubbles(2.4, 10, 300, 900, 0.3))
    s["deep"] = verb(mx(lp_noise_bed(3.0, 160, 1.0), sweep(55, 50, 3.0) * adsr(3.0, 1.0, 1, 1, 1.0) * 0.3, place(blank(3.0), bell(mtof(45), 1.6, 0.3) * 0.2, 1.0)), 1.8, 0.5)
    s["chime"] = verb(mx(*[place(blank(2.6), bell(mtof(m), 1.2) * 0.25, i * 0.2 + RNG.random() * 0.05) for i, m in enumerate((84, 88, 91, 86, 93))]), 1.2, 0.45)
    s["frogs"] = mx(*[place(blank(2.4), voice(240, 200, 0.12, "o", 0.4, 0.6), RNG.random() * 2.2) for _ in range(6)], *[place(blank(2.4), crunch(0.01, 3000, 8000, 0.003, 0.15), RNG.random() * 2.3) for _ in range(20)])
    s["storm"] = verb(mx(filt(noise(3.0), "lp", 300) * adsr(3.0, 0.02, 0.8, 0.4, 1.5) * 1.1, filt(noise(3.0), "bp", (1500, 8000)) * (0.3 + 0.3 * np.sin(2 * np.pi * 0.3 * t3)) * adsr(3.0, 0.6, 1, 1, 0.6) * 0.4), 1.6, 0.4)
    return s


def write(name, y):
    y = np.asarray(y, dtype=np.float64)
    pk = np.max(np.abs(y)) or 1.0
    y = y / pk * 0.89
    fade = min(len(y), int(0.01 * SR)); y[-fade:] *= np.linspace(1, 0, fade)
    tmp = tempfile.NamedTemporaryFile(suffix=".wav", delete=False); tmp.close()
    with wave.open(tmp.name, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((y * 32767).astype(np.int16).tobytes())
    dst = os.path.join(OUT, f"sfx_fin_{name}.mp3")
    subprocess.run([ffmpeg(), "-v", "error", "-y", "-i", tmp.name, "-ac", "1", "-ar", "44100", "-b:a", "96k", dst], check=True)
    os.remove(tmp.name)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    only = set(filter(None, os.environ.get("FIN_ONLY", "").split(",")))
    n = 0
    for k, y in S().items():
        if only and k not in only: continue
        write(k, y); n += 1
    print("wrote", n, "sounds to", OUT)
