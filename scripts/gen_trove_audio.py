"""Treasure Smash sound effects, synthesised from scratch (numpy + scipy; no samples, all original): the hammer's
whoosh and its thud, crack or clang by material, chips and breaks (soil, wood, stone, iron, glass, clay pots), the
pistol, the rattler, the boomstick, rockets and the gem laser, an empty click and a reload, bombs (a hissing fuse, a
throw, a boom and a big boom), walls collapsing and rubble, gold's clink and a diamond's chime, the magical sting when a
treasure pops out, the map, glints, the scanner's sonar ping and the metal detector's beep, the Grand Chest (locked,
and bursting open), the vault, pickups and powers, the guardians (scuttles, flaps, rattling bones, a mimic's bite,
snapping claws, golem stomps, growls, the Warden's roar, cursed urns), the hero, the flow of a stage, menu sounds, and
the worlds' ambience (birds, wind, gulls, owls, crickets, lava, bubbles, drips, chimes, frogs, gears, beeps, crows,
drums, waves). The music is composed live in the game (src/trove/music.ts).

usage: python scripts/gen_trove_audio.py [out-dir]          (default: public/audio/arcade)
  Files: sfx_trove_<name>.mp3 (mono). Needs ffmpeg on PATH or the imageio-ffmpeg package.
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
RNG = np.random.default_rng(20261130)
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "..", "public", "audio", "arcade")


def ffmpeg():
    exe = shutil.which("ffmpeg")
    if exe: return exe
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()


# ---------------------------------------------------------------- building blocks
def n_(d): return max(1, int(round(d * SR)))
def tt(d): return np.arange(n_(d)) / SR
def noise(d): return RNG.standard_normal(n_(d))
def mtof(m): return 440.0 * 2 ** ((m - 69) / 12)


def env(d, a=0.005, dec=0.2, curve=1.0):
    t = tt(d)
    return np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a) / max(dec, 1e-4)) ** curve


def adsr(d, a, dcy, s, r):
    n = n_(d); t = np.arange(n) / SR
    e = np.where(t < a, t / max(a, 1e-4), s + (1 - s) * np.exp(-(t - a) / max(dcy, 1e-4)))
    rel = np.clip((d - t) / max(r, 1e-4), 0, 1)
    return e * rel


def sweep(f0, f1, d, kind="sine", curve="exp"):
    t = tt(d)
    f = f0 * (f1 / f0) ** (t / d) if curve == "exp" else f0 + (f1 - f0) * (t / d)
    ph = 2 * np.pi * np.cumsum(f) / SR
    if kind == "saw": return 2 * ((ph / (2 * np.pi)) % 1) - 1
    if kind == "square": return np.sign(np.sin(ph))
    if kind == "tri": return 2 * np.abs(2 * ((ph / (2 * np.pi)) % 1) - 1) - 1
    return np.sin(ph)


def tone(f, d, kind="sine"): return sweep(f, f, d, kind, "lin")


def filt(y, kind, f, order=2):
    if kind == "bp":
        lo, hi = f
        sos = butter(order, [max(20, lo), min(SR / 2 - 100, hi)], btype="band", fs=SR, output="sos")
    else:
        sos = butter(order, min(SR / 2 - 100, max(20, f)), btype="low" if kind == "lp" else "high", fs=SR, output="sos")
    return sosfilt(sos, y)


def bell(f, d, bright=1.0):
    t = tt(d)
    parts = [(1, 1, d * 0.6), (2.76, 0.5 * bright, d * 0.25), (5.4, 0.3 * bright, d * 0.12), (8.9, 0.15 * bright, d * 0.06)]
    return sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / dec) for r, a, dec in parts)


def pluck(m, d=0.4, bright=4000):
    f = mtof(m); t = tt(d)
    y = sum((0.6 ** k) * np.sin(2 * np.pi * f * (k + 1) * t) for k in range(6)) * np.exp(-t / (d * 0.3))
    return filt(y, "lp", bright)


def brass(m, d, bright=2500):
    f = mtof(m)
    y = sweep(f * 0.995, f, d, "saw", "lin") * 0.6 + sweep(f * 1.004, f * 1.004, d, "saw", "lin") * 0.4
    return filt(y, "lp", bright) * adsr(d, 0.03, 0.2, 0.7, 0.12)


def thud(f0=110, f1=40, d=0.3, g=1.0): return sweep(f0, f1, d) * env(d, 0.002, d * 0.35) * g


def place(y, x, at, g=1.0):
    o = int(at * SR)
    if o >= len(y): return y
    k = min(len(x), len(y) - o)
    y[o:o + k] += x[:k] * g
    return y


def blank(d): return np.zeros(n_(d))


def mx(*a):
    """add sounds of different lengths"""
    y = np.zeros(max(len(x) for x in a))
    for x in a: y[: len(x)] += x
    return y


def verb(y, size=0.6, wet=0.25):
    ir = noise(size) * np.exp(-tt(size) / (size * 0.28))
    ir = filt(ir, "lp", 6000)
    ir /= np.sqrt(np.sum(ir ** 2)) + 1e-9
    w = fftconvolve(y, ir)[: len(y) + n_(size)]
    dry = np.concatenate([y, np.zeros(len(w) - len(y))])
    return dry * (1 - wet) + w * wet


def crunch(d, lo, hi, dec, g=1.0, grains=0):
    y = filt(noise(d), "bp", (lo, hi)) * env(d, 0.001, dec) * g
    for _ in range(grains):
        place(y, filt(noise(0.02), "bp", (lo * 1.5, min(hi * 2, 15000))) * env(0.02, 0.0005, 0.006) * g * 0.6, RNG.random() * d * 0.7)
    return y


def zap(f0, f1, d, kind="square", lp=5000): return filt(sweep(f0, f1, d, kind), "lp", lp) * env(d, 0.001, d * 0.35)


def finish(y, peak=0.9, fade=0.01):
    y = np.asarray(y, dtype=np.float64)
    nf = n_(fade)
    if len(y) > nf: y[-nf:] *= np.linspace(1, 0, nf)
    y[: n_(0.0005)] *= np.linspace(0, 1, n_(0.0005))
    return y / (np.max(np.abs(y)) + 1e-9) * peak


def write(name, y, peak=0.9):
    y = finish(y, peak)
    pcm = (y * 32767).astype(np.int16)
    os.makedirs(OUT, exist_ok=True)
    tmp = os.path.join(tempfile.gettempdir(), f"trove_{name}.wav")
    with wave.open(tmp, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    dst = os.path.join(OUT, f"sfx_trove_{name}.mp3")
    subprocess.run([ffmpeg(), "-y", "-hide_banner", "-loglevel", "error", "-i", tmp, "-codec:a", "libmp3lame", "-b:a", "96k", "-ac", "1", dst], check=True)
    os.remove(tmp)
    print("sfx", name, round(len(y) / SR, 2), "s", flush=True)


S = {}
# ---------------------------------------------------------------- the hammer
d = 0.22; t = tt(d)
S["swing"] = filt(noise(d), "bp", (300, 2400)) * np.sin(np.pi * t / d) ** 2 * 0.8 + sweep(500, 220, d, "tri") * np.sin(np.pi * t / d) * 0.12
y = blank(0.35); place(y, thud(130, 45, 0.22), 0, 1.0); place(y, crunch(0.2, 150, 1400, 0.06, 0.7, 4), 0)
S["smashSoft"] = y
y = blank(0.35); place(y, thud(170, 70, 0.16), 0, 0.8); place(y, crunch(0.15, 400, 3200, 0.04, 0.7, 6), 0)
for i in range(3): place(y, filt(tone(260 + i * 90, 0.08, "tri"), "lp", 1800) * env(0.08, 0.001, 0.03) * 0.35, 0.002 + i * 0.01)
S["smashWood"] = y
y = blank(0.4); place(y, thud(200, 80, 0.12), 0, 0.7); place(y, crunch(0.25, 1200, 9000, 0.05, 0.9, 10), 0)
for i in range(4): place(y, bell(2200 + RNG.random() * 3000, 0.05, 1.5) * 0.08, RNG.random() * 0.06)
S["smashStone"] = y
y = blank(0.6)
for f in (880, 1320, 2210, 3570): place(y, np.sin(2 * np.pi * f * tt(0.55)) * np.exp(-tt(0.55) / (0.18 if f < 2000 else 0.06)) * (0.5 if f < 1500 else 0.25), 0)
place(y, crunch(0.03, 2000, 9000, 0.01, 0.6), 0)
S["clang"] = verb(y, 0.4, 0.2)
y = blank(0.16); place(y, crunch(0.1, 800, 6000, 0.025, 0.8, 4), 0); place(y, thud(220, 120, 0.06), 0, 0.4)
S["chip"] = y
# ---------------------------------------------------------------- the guns
y = blank(0.3); place(y, crunch(0.12, 600, 8000, 0.03, 1.0), 0); place(y, thud(220, 60, 0.12), 0, 0.8); place(y, zap(1800, 600, 0.06), 0, 0.25)
S["pistol"] = verb(y, 0.3, 0.12)
y = blank(0.16); place(y, crunch(0.07, 900, 9000, 0.018, 1.0), 0); place(y, thud(260, 90, 0.07), 0, 0.6)
S["smg"] = y
y = blank(0.6); place(y, crunch(0.35, 200, 6000, 0.09, 1.0, 8), 0); place(y, thud(110, 35, 0.35), 0, 1.0)
y2 = blank(0.6); place(y2, filt(noise(0.05), "bp", (1500, 5000)) * env(0.05, 0.001, 0.015), 0.32, 0.5); place(y2, thud(400, 300, 0.04), 0.37, 0.4)
S["shotgun"] = verb(y + y2, 0.5, 0.2)
d = 0.7; t = tt(d)
y = filt(noise(d), "bp", (300, 3000)) * np.minimum(1, t / 0.05) * np.exp(-t / 0.35) * 0.8
place(y, thud(90, 50, 0.3), 0, 0.8); place(y, sweep(600, 2200, 0.5, "saw") * env(0.5, 0.01, 0.2) * 0.08, 0.02)
S["rocket"] = y
d = 0.12; t = tt(d)
S["laser"] = filt(sweep(2400, 1700, d, "saw"), "bp", (900, 6000)) * env(d, 0.002, 0.05) * 0.7 + np.sin(2 * np.pi * 3100 * t) * env(d, 0.001, 0.03) * 0.3
y = blank(0.12); place(y, filt(noise(0.012), "bp", (2000, 8000)) * env(0.012, 0.0005, 0.004), 0, 0.9); place(y, tone(900, 0.02, "square") * env(0.02, 0.001, 0.006) * 0.2, 0.005)
S["dry"] = y
y = blank(0.45)
for at, f in ((0, 1400), (0.18, 2200), (0.3, 1800)): place(y, filt(noise(0.03), "bp", (f * 0.6, f * 2)) * env(0.03, 0.001, 0.01), at, 0.8); place(y, thud(f * 0.3, f * 0.2, 0.03), at, 0.3)
S["reload"] = y
# ---------------------------------------------------------------- breaking
y = blank(0.4); place(y, crunch(0.3, 100, 1200, 0.08, 1.0, 6), 0); place(y, thud(100, 40, 0.2), 0, 0.6)
S["breakSoft"] = y
y = blank(0.5); place(y, crunch(0.3, 300, 3500, 0.08, 1.0, 12), 0); place(y, thud(150, 60, 0.18), 0, 0.6)
for i in range(4): place(y, filt(tone(180 + RNG.random() * 200, 0.12, "tri"), "lp", 1600) * env(0.12, 0.001, 0.04) * 0.3, RNG.random() * 0.12)
S["breakWood"] = y
y = blank(0.6); place(y, crunch(0.45, 600, 8000, 0.12, 1.0, 16), 0); place(y, thud(160, 50, 0.25), 0, 0.7)
S["breakStone"] = verb(y, 0.4, 0.15)
y = blank(0.8)
for f in (420, 690, 1130, 1890): place(y, np.sin(2 * np.pi * f * tt(0.7)) * np.exp(-tt(0.7) / 0.22) * 0.3, 0)
place(y, crunch(0.2, 1500, 9000, 0.05, 0.8, 8), 0); place(y, thud(120, 45, 0.3), 0, 0.7)
S["breakMetal"] = verb(y, 0.6, 0.25)
y = blank(0.6); place(y, crunch(0.1, 3000, 12000, 0.03, 0.9), 0)
for i in range(10): place(y, bell(3000 + RNG.random() * 5000, 0.15, 2.5) * 0.18, RNG.random() * 0.25)
S["breakGlass"] = verb(y, 0.4, 0.2)
y = blank(0.6); place(y, crunch(0.08, 1200, 9000, 0.02, 1.0), 0)
for i in range(8): place(y, mx(bell(1400 + RNG.random() * 2600, 0.12, 1.4) * 0.2, crunch(0.04, 1500, 8000, 0.01, 0.3)), RNG.random() * 0.3)
place(y, thud(300, 140, 0.08), 0, 0.5)
S["breakPot"] = y
# ---------------------------------------------------------------- bombs
d = 1.4; t = tt(d)
y = filt(noise(d), "lp", 900) * np.exp(-t / 0.5) * 1.6
place(y, thud(80, 28, 0.9), 0, 1.4); place(y, crunch(0.5, 300, 7000, 0.15, 0.7, 14), 0.02)
S["boom"] = verb(y, 1.0, 0.25)
d = 2.4; t = tt(d)
y = filt(noise(d), "lp", 700) * np.exp(-t / 0.9) * 1.8
place(y, thud(70, 22, 1.4), 0, 1.6); place(y, crunch(0.8, 200, 6000, 0.25, 0.8, 22), 0.02); place(y, thud(50, 25, 1.0), 0.15, 0.8)
S["boomBig"] = verb(y, 1.4, 0.3)
d = 1.6; t = tt(d)
y = filt(noise(d), "lp", 500) * np.minimum(1, t / 0.1) * np.exp(-t / 0.7) * 1.2
for i in range(14): place(y, mx(crunch(0.2, 300, 5000, 0.05, 0.5), thud(120 + RNG.random() * 60, 40, 0.18) * 0.5), RNG.random() * 1.0)
S["collapse"] = verb(y, 1.0, 0.25)
y = blank(0.35)
for i in range(4): place(y, mx(crunch(0.1, 300, 3000, 0.03, 0.6), thud(140 + RNG.random() * 80, 60, 0.08) * 0.4), RNG.random() * 0.15)
S["crumble"] = y
d = 1.0; t = tt(d)
S["fuse"] = filt(noise(d), "bp", (2500, 9000)) * (0.6 + 0.4 * np.sin(2 * np.pi * 13 * t)) * np.minimum(1, t / 0.05) * np.minimum(1, (d - t) / 0.2) * 0.5
d = 0.3; t = tt(d)
S["throw"] = filt(noise(d), "bp", (500, 3000)) * np.sin(np.pi * t / d) ** 2 * 0.7
# ---------------------------------------------------------------- treasure
y = blank(0.7)
for i, m in enumerate((84, 88, 91)): place(y, bell(mtof(m), 0.5, 1.6), i * 0.05, 0.4)
place(y, crunch(0.05, 3000, 10000, 0.015, 0.3), 0)
S["gold"] = verb(y, 0.6, 0.25)
y = blank(1.2)
for i, m in enumerate((88, 95, 100, 107)): place(y, bell(mtof(m), 0.9, 2.0), i * 0.06, 0.32)
d = 1.0; t = tt(d)
place(y, np.sin(2 * np.pi * mtof(112) * t) * np.exp(-t / 0.4) * (0.5 + 0.5 * np.sin(2 * np.pi * 12 * t)) * 0.15, 0.2)
S["diamond"] = verb(y, 0.9, 0.35)
y = blank(1.1)
d = 0.8; t = tt(d)
place(y, sum(np.sin(2 * np.pi * mtof(m) * t) * 0.18 for m in (76, 83, 88)) * np.minimum(1, t / 0.15) * np.exp(-t / 0.4), 0)
for i, m in enumerate((91, 95, 98, 103)): place(y, bell(mtof(m), 0.6, 1.8), 0.08 + i * 0.07, 0.28)
S["reveal"] = verb(y, 1.0, 0.35)
y = blank(0.9); place(y, filt(noise(0.35), "bp", (1500, 7000)) * env(0.35, 0.02, 0.12) * 0.4, 0)
for i, m in enumerate((79, 83, 86)): place(y, pluck(m, 0.4, 5000), 0.12 + i * 0.09, 0.5)
S["map"] = verb(y, 0.7, 0.3)
y = blank(0.4); place(y, bell(mtof(103), 0.3, 2.4), 0, 0.5); place(y, bell(mtof(110), 0.2, 2.4), 0.04, 0.3)
S["glint"] = verb(y, 0.6, 0.35)
d = 1.4; t = tt(d)
y = np.sin(2 * np.pi * 1100 * t) * np.exp(-t / 0.35) * 0.6 + np.sin(2 * np.pi * 1650 * t) * np.exp(-t / 0.2) * 0.2
place(y, sweep(300, 1200, 0.25, "sine") * env(0.25, 0.01, 0.1) * 0.3, 0)
S["scan"] = verb(y, 1.2, 0.45)
y = blank(0.5)
for i in range(3): place(y, tone(1760 + i * 220, 0.06, "sine") * env(0.06, 0.002, 0.025), i * 0.08, 0.5)
S["scanHit"] = verb(y, 0.5, 0.25)
y = blank(0.09); place(y, tone(1320, 0.05, "square") * env(0.05, 0.002, 0.02) * 0.4, 0); place(y, tone(2640, 0.03, "sine") * env(0.03, 0.001, 0.01) * 0.3, 0)
S["beep"] = filt(y, "lp", 6000)
y = blank(0.6); place(y, thud(160, 90, 0.08), 0, 0.6); place(y, crunch(0.05, 1500, 7000, 0.015, 0.6), 0.01)
for f in (300, 450): place(y, np.sin(2 * np.pi * f * tt(0.3)) * np.exp(-tt(0.3) / 0.1) * 0.3, 0.02)
place(y, zap(500, 300, 0.25, "square", 1500) * 0.25, 0.15)
S["chestLocked"] = verb(y, 0.4, 0.2)
y = blank(3.2)
d = 0.6; t = tt(d)
place(y, filt(sweep(70, 160, d, "saw"), "lp", 600) * env(d, 0.05, 0.3) * 0.5, 0)
place(y, crunch(0.3, 200, 3000, 0.1, 0.6, 6), 0.3)
for i, m in enumerate((60, 64, 67, 72)): place(y, brass(m, 0.9, 3000), 0.5 + i * 0.12, 0.35)
for i, m in enumerate((84, 88, 91, 96, 100, 103, 108)): place(y, bell(mtof(m), 0.9, 2.0), 0.7 + i * 0.09, 0.22)
place(y, brass(72, 1.4, 3500) + brass(76, 1.4, 3500) * 0.7 + brass(79, 1.4, 3500) * 0.6, 1.3, 0.35)
for i in range(18): place(y, bell(mtof(96 + RNG.integers(0, 18)), 0.3, 2.0), 1.0 + RNG.random() * 1.8, 0.1)
S["chestOpen"] = verb(y, 1.4, 0.35)
y = blank(2.2)
for i, m in enumerate((67, 71, 74, 79)): place(y, brass(m, 0.35, 3000), i * 0.13, 0.45)
place(y, brass(79, 1.2, 3500) + brass(83, 1.2, 3500) * 0.8 + brass(86, 1.2, 3500) * 0.6, 0.55, 0.4)
for i, m in enumerate((91, 95, 98, 103)): place(y, bell(mtof(m), 0.7, 2.0), 0.55 + i * 0.07, 0.22)
S["allFound"] = verb(y, 1.2, 0.35)
y = blank(1.2)
for f in (180, 270, 405): place(y, np.sin(2 * np.pi * f * tt(1.1)) * np.exp(-tt(1.1) / 0.4) * 0.3, 0)
place(y, crunch(0.3, 400, 4000, 0.1, 0.6, 8), 0); place(y, thud(90, 35, 0.6), 0, 0.9)
S["vault"] = verb(y, 1.0, 0.35)
# ---------------------------------------------------------------- pickups and powers
y = blank(0.3); place(y, bell(mtof(90), 0.25, 1.5), 0, 0.5); place(y, bell(mtof(95), 0.22, 1.5), 0.06, 0.45)
S["coin"] = y
y = blank(0.4); place(y, crunch(0.06, 1500, 8000, 0.02, 0.6), 0)
for i, (at, f) in enumerate(((0.06, 700), (0.14, 900))): place(y, mx(thud(f, f * 0.7, 0.05), filt(noise(0.04), "bp", (2000, 6000)) * env(0.04, 0.001, 0.01) * 0.4), at, 0.6)
S["ammo"] = y
y = blank(0.5); place(y, filt(noise(0.3), "bp", (2500, 8000)) * env(0.3, 0.01, 0.12) * 0.4, 0); place(y, thud(300, 200, 0.06), 0, 0.5); place(y, bell(mtof(84), 0.2, 1.2) * 0.3, 0.05)
S["bomb"] = y
y = blank(0.6)
for i, m in enumerate((72, 76, 79, 84)): place(y, pluck(m, 0.35, 4500), i * 0.06, 0.45)
S["health"] = verb(y, 0.5, 0.2)
y = blank(0.8)
for i, m in enumerate((72, 79, 84, 88, 91)): place(y, zap(mtof(m), mtof(m) * 1.02, 0.18, "square", 4000) * 0.35, i * 0.07)
S["power"] = verb(y, 0.6, 0.25)
d = 1.0; t = tt(d)
S["shield"] = verb(sum(np.sin(2 * np.pi * (f + 7 * np.sin(2 * np.pi * 7 * t)) * t) for f in (620, 930, 1240)) * adsr(d, 0.04, 0.3, 0.4, 0.3) * 0.3, 0.7, 0.35)
y = blank(0.4); place(y, sweep(1400, 300, 0.25, "tri") * env(0.25, 0.002, 0.1) * 0.5, 0); place(y, crunch(0.1, 2000, 9000, 0.03, 0.4), 0)
S["shieldPop"] = verb(y, 0.4, 0.2)
# ---------------------------------------------------------------- guardians
y = blank(0.4)
for i in range(9): place(y, filt(noise(0.012), "bp", (2500, 8000)) * env(0.012, 0.0005, 0.004), i * 0.035 + RNG.random() * 0.01, 0.7)
S["scuttle"] = y
d = 0.25; t = tt(d)
S["flap"] = filt(noise(d), "bp", (300, 1800)) * (0.5 + 0.5 * np.sin(2 * np.pi * 18 * t)) * np.sin(np.pi * t / d) * 0.8
y = blank(0.6)
for i in range(10): place(y, filt(tone(900 + RNG.random() * 1400, 0.03, "square"), "bp", (600, 5000)) * env(0.03, 0.001, 0.01) * 0.5, RNG.random() * 0.45)
S["rattle"] = y
y = blank(0.6); place(y, crunch(0.08, 400, 4000, 0.02, 0.8), 0); place(y, thud(200, 90, 0.1), 0, 0.7)
place(y, filt(sweep(160, 90, 0.35, "saw"), "lp", 900) * env(0.35, 0.02, 0.15) * 0.5, 0.05)
S["mimicBite"] = verb(y, 0.4, 0.2)
y = blank(0.9); place(y, filt(tone(140, 0.4, "saw"), "lp", 700) * adsr(0.4, 0.05, 0.2, 0.6, 0.1) * 0.5, 0)
place(y, filt(sweep(200, 700, 0.3, "saw"), "bp", (300, 2000)) * env(0.3, 0.02, 0.12) * 0.4, 0.35)
S["mimicWake"] = verb(y, 0.6, 0.3)
y = blank(0.35)
for at in (0, 0.12): place(y, mx(crunch(0.05, 1500, 8000, 0.012, 0.9), thud(500, 300, 0.03) * 0.5), at)
S["crabSnap"] = y
y = blank(0.9); place(y, thud(60, 25, 0.6), 0, 1.3); place(y, crunch(0.4, 80, 1200, 0.12, 0.8, 8), 0)
S["stomp"] = verb(y, 0.8, 0.25)
d = 0.7; t = tt(d)
S["growl"] = filt(sweep(140, 90, d, "saw") * (0.6 + 0.4 * np.sin(2 * np.pi * 23 * t)) + filt(noise(d), "lp", 600) * 0.4, "lp", 1200) * adsr(d, 0.06, 0.3, 0.6, 0.2)
y = blank(0.6); place(y, sweep(900, 200, 0.3, "square") * env(0.3, 0.002, 0.1) * 0.25, 0); place(y, crunch(0.2, 400, 5000, 0.05, 0.8, 6), 0)
S["enemyDie"] = verb(y, 0.4, 0.2)
y = blank(1.4); place(y, sweep(500, 80, 0.8, "saw") * env(0.8, 0.01, 0.3) * 0.3, 0); place(y, crunch(0.8, 100, 4000, 0.25, 1.0, 16), 0); place(y, thud(70, 25, 0.8), 0.1, 1.0)
S["enemyDieBig"] = verb(y, 1.0, 0.3)
y = blank(0.2); place(y, crunch(0.06, 800, 6000, 0.015, 0.8), 0); place(y, thud(300, 140, 0.06), 0, 0.6)
S["hit"] = y
d = 1.8; t = tt(d)
y = filt(sweep(90, 55, d, "saw") * (0.7 + 0.3 * np.sin(2 * np.pi * 31 * t)) + sweep(180, 110, d, "saw") * 0.4, "lp", 1400) * adsr(d, 0.1, 0.6, 0.7, 0.5)
place(y, filt(noise(d), "lp", 900) * adsr(d, 0.1, 0.6, 0.5, 0.5) * 0.4, 0)
S["roar"] = verb(y, 1.4, 0.4)
y = blank(0.8); place(y, crunch(0.12, 1200, 9000, 0.03, 1.0), 0)
for i in range(6): place(y, bell(1000 + RNG.random() * 2500, 0.15, 1.6) * 0.2, RNG.random() * 0.2)
place(y, sweep(800, 2400, 0.4, "sine") * env(0.4, 0.05, 0.2) * 0.3, 0.1)
S["urnBreak"] = verb(y, 0.8, 0.35)
d = 0.9; t = tt(d)
S["urnSpawn"] = verb(filt(sweep(200, 900, d, "saw"), "bp", (300, 3000)) * np.sin(np.pi * t / d) * 0.5 + filt(noise(d), "bp", (500, 3000)) * np.sin(np.pi * t / d) * 0.3, 1.0, 0.45)
# ---------------------------------------------------------------- the hero and the flow
y = blank(0.4); place(y, filt(sweep(380, 220, 0.25, "saw"), "lp", 2000) * env(0.25, 0.01, 0.1) * 0.5, 0); place(y, thud(150, 60, 0.12), 0, 0.6)
S["hurt"] = y
y = blank(1.6)
for i, m in enumerate((67, 63, 60, 55)): place(y, brass(m, 0.4, 1600), i * 0.22, 0.4)
S["down"] = verb(y, 0.8, 0.3)
y = blank(0.25); place(y, sweep(260, 700, 0.15, "tri") * env(0.15, 0.004, 0.06), 0, 0.6); place(y, filt(noise(0.08), "bp", (500, 2500)) * env(0.08, 0.002, 0.03), 0, 0.25)
S["jump"] = y
y = blank(0.3); place(y, thud(140, 55, 0.15), 0, 0.8); place(y, crunch(0.08, 200, 1500, 0.025, 0.4), 0)
S["land"] = y
y = blank(1.2)
for i, m in enumerate((72, 79)): place(y, brass(m, 0.25, 3000), i * 0.16, 0.5)
place(y, brass(84, 0.7, 3500) + brass(88, 0.7, 3500) * 0.6, 0.34, 0.45)
S["go"] = verb(y, 0.8, 0.3)
y = blank(2.0)
for i, m in enumerate((60, 64, 67, 72, 76)): place(y, pluck(m, 0.6, 4000), i * 0.1, 0.5)
place(y, brass(72, 1.0, 2500) + brass(79, 1.0, 2500) * 0.6, 0.55, 0.35)
for i, m in enumerate((91, 96, 100)): place(y, bell(mtof(m), 0.7, 1.6), 0.6 + i * 0.08, 0.18)
S["stageStart"] = verb(y, 1.0, 0.35)
y = blank(2.6)
for i, m in enumerate((72, 76, 79, 84, 88)): place(y, brass(m, 0.3, 3200), i * 0.11, 0.42)
place(y, brass(84, 1.4, 3600) + brass(88, 1.4, 3600) * 0.8 + brass(91, 1.4, 3600) * 0.6, 0.6, 0.4)
for i in range(14): place(y, bell(mtof(91 + RNG.integers(0, 16)), 0.4, 2.0), 0.6 + RNG.random() * 1.4, 0.12)
S["clear"] = verb(y, 1.3, 0.35)
y = blank(3.4)
for i, m in enumerate((60, 64, 67, 72, 76, 79, 84)): place(y, brass(m, 0.35, 3200), i * 0.12, 0.4)
place(y, brass(72, 2.0, 3800) + brass(76, 2.0, 3800) * 0.8 + brass(79, 2.0, 3800) * 0.7 + brass(84, 2.0, 3800) * 0.6, 0.9, 0.4)
for i in range(22): place(y, bell(mtof(88 + RNG.integers(0, 20)), 0.5, 2.0), 0.9 + RNG.random() * 2.0, 0.1)
S["worldClear"] = verb(y, 1.5, 0.4)
d = 0.9; t = tt(d)
S["whoosh"] = filt(noise(d), "bp", (300, 4000)) * np.sin(np.pi * t / d) ** 2 * 0.8
y = blank(0.08); place(y, tone(1200, 0.04, "square") * env(0.04, 0.001, 0.012) * 0.3, 0); place(y, thud(500, 300, 0.03), 0, 0.3)
S["tap"] = filt(y, "lp", 5000)
y = blank(0.3); place(y, sweep(500, 1100, 0.12, "tri") * env(0.12, 0.003, 0.05) * 0.5, 0); place(y, sweep(700, 1500, 0.12, "tri") * env(0.12, 0.003, 0.05) * 0.4, 0.07)
S["open"] = y
y = blank(0.7)
for i, m in enumerate((84, 88, 91, 96)): place(y, bell(mtof(m), 0.4, 1.4), i * 0.06, 0.32)
place(y, crunch(0.06, 2000, 9000, 0.02, 0.3), 0)
S["buy"] = verb(y, 0.6, 0.25)
y = blank(0.9)
for i, m in enumerate((67, 71, 74, 79, 83, 86)): place(y, zap(mtof(m), mtof(m), 0.12, "square", 4500) * 0.3, i * 0.06)
S["upgrade"] = verb(y, 0.6, 0.25)
y = blank(0.9)
for i, (at, f) in enumerate(((0, 600), (0.1, 800), (0.2, 700))): place(y, thud(f, f * 0.6, 0.05) + crunch(0.05, 1500, 6000, 0.015, 0.4), at, 0.6)
for i, m in enumerate((79, 84, 88)): place(y, pluck(m, 0.4, 5000), 0.32 + i * 0.08, 0.45)
S["supply"] = verb(y, 0.6, 0.25)
y = blank(0.6)
for i in range(3): place(y, tone(880, 0.1, "square") * env(0.1, 0.003, 0.05) * 0.4, i * 0.16)
S["warn"] = filt(y, "lp", 4000)


# ---------------------------------------------------------------- ambience (played quietly, left or right)
def chirp_seq(fs, d=0.08, gap=0.05, g=0.5):
    y = blank(len(fs) * (d + gap) + 0.2)
    for i, (f0, f1) in enumerate(fs): place(y, sweep(f0, f1, d) * env(d, 0.005, d * 0.4) * g, i * (d + gap))
    return y


S["birdA"] = verb(chirp_seq([(3400, 5100), (3100, 4800), (3800, 5300), (3300, 4600)], 0.06, 0.035), 0.5, 0.2)
d = 0.9; t = tt(d)
S["birdB"] = verb(np.sin(2 * np.pi * (2700 + 700 * np.sin(2 * np.pi * 18 * t)) * t) * adsr(d, 0.05, 0.3, 0.5, 0.2) * 0.4, 0.5, 0.25)
d = 2.2; t = tt(d)
S["wind"] = filt(noise(d), "bp", (200, 1200)) * np.sin(np.pi * t / d) ** 2 * 0.6
y = blank(0.9)
place(y, filt(sweep(1500, 850, 0.2, "saw"), "bp", (700, 2600)) * env(0.2, 0.01, 0.08) * 0.5, 0)
place(y, filt(sweep(1300, 650, 0.3, "saw"), "bp", (600, 2400)) * env(0.3, 0.01, 0.12) * 0.5, 0.24)
S["gull"] = verb(y, 0.8, 0.35)
y = blank(1.3)
for i, at in enumerate((0, 0.45)): place(y, filt(tone(360 - i * 25, 0.34, "tri"), "lp", 900) * adsr(0.34, 0.05, 0.15, 0.6, 0.12), at, 0.5)
S["owl"] = verb(y, 1.0, 0.45)
y = blank(1.4)
for i in range(6): place(y, tone(4400, 0.05, "sine") * (np.sin(2 * np.pi * 62 * tt(0.05)) > 0) * env(0.05, 0.003, 0.02) * 0.35, i * 0.2 + (i % 2) * 0.05)
S["crickets"] = y
y = blank(1.6)
for i in range(6): place(y, thud(90 + RNG.random() * 60, 40, 0.15) * 0.5 + filt(noise(0.15), "lp", 500) * env(0.15, 0.01, 0.05) * 0.4, i * 0.22 + RNG.random() * 0.1)
S["lava"] = verb(y, 0.8, 0.3)
y = blank(1.2)
for i in range(7):
    f = 400 + RNG.random() * 700
    place(y, sweep(f, f * 1.8, 0.06) * env(0.06, 0.003, 0.025) * 0.5, i * 0.12 + RNG.random() * 0.05)
S["bubbles"] = verb(y, 0.6, 0.3)
y = blank(1.6)
for i, at in enumerate((0, 0.55, 1.1)): f = 1200 + RNG.random() * 900; place(y, sweep(f, f * 0.55, 0.05) * env(0.05, 0.001, 0.02) * 0.6, at)
S["drip"] = verb(y, 1.2, 0.55)
y = blank(1.6)
for i, m in enumerate((93, 97, 100, 105, 102)): place(y, bell(mtof(m), 1.0, 1.0), i * 0.18, 0.25)
S["chimes"] = verb(y, 1.0, 0.45)
y = blank(0.9)
for i in range(3): place(y, filt(np.sign(np.sin(2 * np.pi * 92 * tt(0.16))), "bp", (150, 900)) * env(0.16, 0.01, 0.06), i * 0.22, 0.5)
S["frog"] = verb(y, 0.6, 0.3)
y = blank(1.4)
for i in range(6): place(y, bell(620 + (i % 3) * 200, 0.12, 2.4) * 0.35 + crunch(0.12, 1500, 5000, 0.01, 0.2), i * 0.2)
S["gears"] = verb(y, 0.7, 0.3)
y = blank(1.2)
for i, f in enumerate((1250, 1650, 950, 2050, 1450)): place(y, tone(f, 0.06, "square") * env(0.06, 0.002, 0.02) * 0.3, i * 0.11)
S["beeps"] = y
y = blank(0.9)
for at in (0, 0.34): place(y, filt(sweep(720, 530, 0.22, "saw") + filt(noise(0.22), "bp", (800, 2200)) * 0.6, "bp", (500, 2500)) * env(0.22, 0.01, 0.1) * 0.5, at)
S["crow"] = verb(y, 0.8, 0.35)
y = blank(1.6)
for i, at in enumerate((0, 0.3, 0.45, 0.75, 1.05, 1.2)): place(y, mx(thud(120 if i % 3 else 80, 45, 0.2) * (1 if i % 3 else 1.3), filt(noise(0.05), "bp", (200, 1200)) * env(0.05, 0.001, 0.02) * 0.3), at, 0.6)
S["drums"] = verb(y, 1.0, 0.35)
d = 2.4; t = tt(d)
S["waves"] = filt(noise(d), "lp", 900) * (np.sin(np.pi * t / d) ** 1.5) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.4 * t)) * 0.7

if __name__ == "__main__":
    for k, y in S.items(): write(k, y, peak=0.85 if k not in ("wind", "lava", "waves", "boomBig") else 0.72)
    print("done:", len(S), "sounds into", os.path.abspath(OUT))
