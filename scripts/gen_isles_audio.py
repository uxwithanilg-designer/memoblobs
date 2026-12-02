"""Throttle Isles sound effects, synthesised from scratch (numpy + scipy; no samples, all original): jumps, soft and hard
landings, a whoosh for tricks and a fanfare for sticking the landing, crashes and the long fall, a respawn chime,
skids, bounce and boost pads, crumbling and creaking planks; coins, stars, fuel, nitro (the pickup and the roar), a
shield, a magnet, the low-fuel warning and the sputter of an empty tank; the boss (cannon shots, explosions, roars, hits,
swoops, its fall); the hazards (hammer swings, piston clanks, sweeper whirs, laser zaps, fans, fire, rolling barrels,
falling rocks); checkpoint dings, section gates, a missed gate, stage starts and clears, go, combos; menu sounds; and
the worlds' ambience (wind, birds, gulls, crickets, the city, lava, chimes, the jungle, owls, thunder, a hum, desert
wind, cracking ice, a fairground tune). The engine and the music are made live in the game (src/isles/sound.ts, music.ts).

usage: python scripts/gen_isles_audio.py [out-dir]          (default: public/audio/arcade)
  Files: sfx_isles_<name>.mp3 (mono). Needs ffmpeg on PATH or the imageio-ffmpeg package.  ISLES_ONLY=a,b writes some.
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
    tmp = os.path.join(tempfile.gettempdir(), f"isles_{name}.wav")
    with wave.open(tmp, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    dst = os.path.join(OUT, f"sfx_isles_{name}.mp3")
    subprocess.run([ffmpeg(), "-y", "-hide_banner", "-loglevel", "error", "-i", tmp, "-codec:a", "libmp3lame", "-b:a", "96k", "-ac", "1", dst], check=True)
    os.remove(tmp)
    print("sfx", name, round(len(y) / SR, 2), "s", flush=True)


# ---------------------------------------------------------------- voices (formant filtered)
FORM = {"u": (350, 800, 2400), "a": (750, 1150, 2600), "o": (500, 900, 2500), "e": (400, 2000, 2550), "i": (300, 2300, 3000)}


def voice(f0, f1, d, vowel="u", rough=0.3, breath=0.25, wob=4.0, wob_d=0.06, g=1.0):
    t = tt(d)
    f = f0 * (f1 / f0) ** (t / d) * (1 + np.sin(2 * np.pi * wob * t) * wob_d)
    ph = 2 * np.pi * np.cumsum(f) / SR
    src = 2 * ((ph / (2 * np.pi)) % 1) - 1
    if rough: src *= 1 + rough * np.sin(2 * np.pi * (38 + RNG.random() * 20) * t)
    src = src + noise(d) * breath
    f1_, f2_, f3_ = FORM[vowel]
    y = filt(src, "bp", (f1_ * 0.7, f1_ * 1.3)) + filt(src, "bp", (f2_ * 0.8, f2_ * 1.2)) * 0.5 + filt(src, "bp", (f3_ * 0.85, f3_ * 1.15)) * 0.25
    return y * adsr(d, 0.05, d * 0.4, 0.7, d * 0.3) * g



def explosion(d, sub, dec, g_sub=1.2, grains=14):
    y = mx(crunch(d, 40, 5000, dec, 1.0, grains), thud(sub, 22, min(d, 0.9), g_sub), filt(noise(d), "lp", 220) * env(d, 0.01, dec * 1.8) * 0.9)
    return verb(y, 1.0 + d * 0.5, 0.3)


def whoosh(d, lo, hi, g=1.0):
    t = tt(d)
    y = filt(noise(d), "bp", (lo, hi)) * np.sin(np.pi * t / d) ** 1.5
    return y * g


def S():
    s = {}
    s["jump"] = mx(thud(160, 90, 0.18, 0.6), whoosh(0.3, 500, 3000, 0.6), sweep(240, 420, 0.18) * env(0.18, 0.005, 0.06) * 0.25)
    s["land"] = mx(thud(110, 45, 0.25, 1.0), crunch(0.18, 150, 2500, 0.05, 0.6, 4))
    s["landHard"] = mx(thud(90, 30, 0.45, 1.4), crunch(0.35, 100, 3500, 0.09, 0.9, 10), place(blank(0.5), crunch(0.08, 2000, 7000, 0.02, 0.4), 0.05))
    s["perfect"] = mx(*[place(blank(1.0), brass(m, 0.45) * 0.45, i * 0.09) for i, m in enumerate((67, 71, 74, 79))], *[place(blank(1.0), bell(mtof(m), 0.4) * 0.25, 0.3 + i * 0.05) for i, m in enumerate((91, 95))])
    s["trick"] = whoosh(0.55, 400, 4000, 1.0)
    s["crash"] = verb(mx(crunch(0.9, 80, 6000, 0.2, 1.0, 24), thud(100, 30, 0.6, 1.4), *[place(blank(1.2), bell(1200 + RNG.random() * 2000, 0.25, 1.5) * 0.25, 0.1 + RNG.random() * 0.6) for _ in range(5)]), 0.9, 0.25)
    s["fall"] = mx(whoosh(1.6, 200, 1600, 0.9), sweep(900, 120, 1.6) * env(1.6, 0.1, 0.7) * 0.12)
    s["respawn"] = mx(*[place(blank(0.9), pluck(m, 0.4) * 0.5, i * 0.07) for i, m in enumerate((60, 64, 67, 72, 76))], sweep(300, 1200, 0.6) * env(0.6, 0.2, 0.2) * 0.15)
    s["skid"] = filt(noise(0.5), "bp", (1500, 5000)) * adsr(0.5, 0.03, 0.2, 0.6, 0.15) * 0.6
    s["bounce"] = mx(sweep(180, 900, 0.3, "tri") * env(0.3, 0.005, 0.12) * 0.7, thud(220, 120, 0.12, 0.5))
    s["boostPad"] = mx(sweep(300, 1400, 0.35, "saw") * env(0.35, 0.01, 0.15) * 0.25, whoosh(0.4, 800, 5000, 0.6))
    s["crumble"] = mx(*[place(blank(0.9), crunch(0.12, 150, 2500, 0.03, 0.7), RNG.random() * 0.7) for _ in range(8)], thud(80, 40, 0.5, 0.6))
    s["creak"] = filt(sweep(90, 140, 0.7, "saw"), "bp", (200, 900)) * adsr(0.7, 0.1, 0.3, 0.5, 0.2) * 0.6
    s["coin"] = mx(bell(mtof(88), 0.25) * 0.6, place(blank(0.3), bell(mtof(93), 0.25) * 0.5, 0.05))
    s["star"] = mx(*[place(blank(0.8), bell(mtof(m), 0.4) * 0.45, i * 0.06) for i, m in enumerate((84, 88, 91, 96))], sweep(800, 2400, 0.5) * env(0.5, 0.05, 0.2) * 0.08)
    s["fuel"] = mx(filt(noise(0.4), "bp", (300, 1500)) * env(0.4, 0.02, 0.12) * 0.6, *[place(blank(0.6), pluck(m, 0.3) * 0.4, 0.1 + i * 0.07) for i, m in enumerate((64, 69, 72))])
    s["nitro"] = verb(mx(whoosh(1.0, 200, 3000, 1.0), sweep(80, 260, 1.0, "saw") * adsr(1.0, 0.05, 0.3, 0.6, 0.3) * 0.25, crunch(0.3, 1000, 6000, 0.1, 0.4, 6)), 0.6, 0.2)
    s["nitroPick"] = mx(sweep(400, 1600, 0.3, "square") * env(0.3, 0.01, 0.1) * 0.2, bell(mtof(84), 0.3) * 0.4)
    s["shield"] = mx(sweep(300, 900, 0.6, "tri") * adsr(0.6, 0.05, 0.2, 0.6, 0.2) * 0.4, filt(noise(0.6), "bp", (2000, 6000)) * adsr(0.6, 0.05, 0.2, 0.4, 0.2) * 0.3)
    s["magnet"] = mx(*[place(blank(0.6), zap(mtof(m), mtof(m) * 1.02, 0.1, "square", 3000) * 0.35, i * 0.08) for i, m in enumerate((72, 76, 79))])
    s["empty"] = mx(*[place(blank(1.0), thud(70, 40, 0.12, 0.6), i * 0.18 + RNG.random() * 0.05) for i in range(5)])
    s["warn"] = mx(*[place(blank(0.6), zap(mtof(81), mtof(81), 0.1, "square", 3000) * 0.4, i * 0.2) for i in range(3)])
    s["cannon"] = mx(thud(140, 40, 0.5, 1.4), crunch(0.5, 60, 4000, 0.12, 1.0, 8), filt(noise(0.6), "lp", 300) * env(0.6, 0.01, 0.25) * 0.7)
    s["boom"] = explosion(1.2, 90, 0.25)
    s["bossRoar"] = verb(mx(voice(70, 45, 2.0, "a", 1.0, 0.5, 4, 0.12), voice(140, 90, 2.0, "o", 0.8, 0.3, 5, 0.1, 0.5), thud(50, 25, 1.2, 0.6)), 1.4, 0.35)
    s["bossHit"] = mx(explosion(0.8, 110, 0.18, 1.0, 10), voice(160, 90, 0.6, "a", 0.9, 0.5, 8, 0.1, 0.6))
    s["bossDown"] = verb(mx(explosion(2.2, 70, 0.5, 1.8, 30), *[place(blank(2.6), brass(m, 0.5) * 0.4, 0.8 + i * 0.16) for i, m in enumerate((60, 64, 67, 72))]), 1.2, 0.3)
    s["bossSwoop"] = mx(whoosh(1.2, 100, 1200, 1.0), voice(110, 70, 1.0, "o", 0.8, 0.4, 6, 0.1, 0.4))
    s["hammer"] = whoosh(0.5, 200, 1500, 0.9)
    s["piston"] = mx(bell(300, 0.3, 2) * 0.4, thud(120, 60, 0.2, 0.7), crunch(0.12, 800, 5000, 0.03, 0.5))
    s["sweeper"] = filt(sweep(60, 60, 0.8, "saw") * (0.5 + 0.5 * np.sin(2 * np.pi * 12 * tt(0.8))), "lp", 900) * adsr(0.8, 0.1, 0.3, 0.6, 0.2) * 0.6
    s["laser"] = mx(zap(1800, 600, 0.3, "saw", 7000) * 0.5, tone(2400, 0.3) * env(0.3, 0.005, 0.1) * 0.2)
    s["fan"] = filt(noise(1.0), "bp", (300, 1800)) * adsr(1.0, 0.2, 0.3, 0.8, 0.3) * 0.7
    s["fire"] = mx(filt(noise(0.8), "bp", (150, 1800)) * adsr(0.8, 0.05, 0.3, 0.6, 0.3), crunch(0.8, 2000, 7000, 0.4, 0.3, 25))
    s["barrel"] = mx(*[place(blank(0.8), thud(100, 60, 0.12, 0.6), i * 0.2) for i in range(4)], filt(noise(0.8), "lp", 400) * 0.3)
    s["rock"] = mx(thud(80, 30, 0.4, 1.2), crunch(0.4, 100, 3000, 0.1, 0.8, 12))
    s["checkpoint"] = mx(bell(mtof(84), 0.5) * 0.5, place(blank(0.7), bell(mtof(91), 0.5) * 0.5, 0.1))
    s["gate"] = verb(mx(*[place(blank(1.4), brass(m, 0.6) * 0.5, i * 0.13) for i, m in enumerate((60, 64, 67, 72))], place(blank(1.4), brass(76, 0.8) * 0.6, 0.55)), 0.9, 0.25)
    s["gateFail"] = mx(*[place(blank(1.2), brass(m, 0.4) * 0.45, i * 0.22) for i, m in enumerate((60, 57, 53))])
    s["stageStart"] = verb(mx(thud(90, 30, 0.8, 1.5), crunch(0.5, 40, 4000, 0.12, 0.6, 6), brass(52, 1.1, 1400) * 0.7, brass(59, 1.1, 1400) * 0.5, sweep(200, 1600, 0.9, "saw") * adsr(0.9, 0.6, 0.2, 0.5, 0.2) * 0.12), 1.2, 0.3)
    s["stageClear"] = verb(mx(*[place(blank(2.4), brass(m, 0.5) * 0.5, i * 0.14) for i, m in enumerate((60, 64, 67, 72, 76))], place(blank(2.4), brass(79, 1.2) * 0.7, 0.8), place(blank(2.4), brass(72, 1.2) * 0.5, 0.8), place(blank(2.4), thud(90, 40, 0.6, 1.0), 0.8)), 1.2, 0.3)
    s["go"] = mx(brass(67, 0.4, 3000) * 0.6, brass(74, 0.4, 3000) * 0.5, thud(120, 60, 0.2, 0.6))
    s["combo"] = mx(*[place(blank(0.6), zap(mtof(m), mtof(m), 0.1, "square", 4000) * 0.35, i * 0.07) for i, m in enumerate((76, 81, 84, 88))])
    s["tap"] = mx(tone(900, 0.05) * env(0.05, 0.001, 0.015) * 0.6, crunch(0.03, 2000, 8000, 0.006, 0.3))
    s["open"] = mx(sweep(400, 900, 0.14) * env(0.14, 0.005, 0.05) * 0.5, crunch(0.08, 1500, 6000, 0.02, 0.3))
    s["buy"] = mx(s["coin"], place(blank(0.5), bell(mtof(96), 0.3) * 0.4, 0.1))
    s["upgrade"] = mx(*[place(blank(0.7), pluck(m, 0.3) * 0.5, i * 0.06) for i, m in enumerate((72, 76, 79, 84, 88))])
    s["equip"] = mx(crunch(0.08, 800, 5000, 0.02, 0.6), place(blank(0.35), crunch(0.06, 600, 3000, 0.015, 0.7), 0.1), thud(200, 100, 0.06, 0.3))
    t = tt(4.0)
    s["ambWind"] = filt(noise(4.0), "bp", (200, 1200)) * (0.5 + 0.5 * np.sin(2 * np.pi * 0.25 * t)) * adsr(4.0, 1.0, 1, 1, 1.0)
    s["ambBirds"] = mx(*[place(blank(2.0), sweep(2400 + RNG.random() * 1200, 3200 + RNG.random() * 1200, 0.12) * env(0.12, 0.01, 0.05) * 0.4, i * 0.18 + RNG.random() * 0.08) for i in range(8)])
    s["ambGulls"] = mx(*[place(blank(2.0), voice(900, 1300, 0.25, "e", 0.1, 0.1, 12, 0.04, 0.5), i * 0.35 + RNG.random() * 0.1) for i in range(4)])
    s["ambCrickets"] = mx(*[place(blank(2.0), tone(4300, 0.05) * env(0.05, 0.002, 0.02) * (0.5 + 0.5 * np.sin(2 * np.pi * 60 * tt(0.05))), i * 0.11) for i in range(16)])
    s["ambCity"] = mx(filt(noise(3.0), "lp", 250) * adsr(3.0, 0.8, 1, 1, 0.8) * 0.6, place(blank(3.0), brass(57, 0.5, 1600) * 0.3, 1.2), place(blank(3.0), brass(60, 0.4, 1600) * 0.25, 1.8))
    s["ambLava"] = mx(filt(noise(3.0), "lp", 150) * adsr(3.0, 0.5, 1, 1, 0.8) * 0.8, *[place(blank(3.0), sweep(200, 500, 0.08) * env(0.08, 0.005, 0.03) * 0.4, RNG.random() * 2.8) for _ in range(14)])
    s["ambChimes"] = mx(*[place(blank(2.6), bell(mtof(m), 1.2) * 0.3, i * 0.22 + RNG.random() * 0.05) for i, m in enumerate((84, 88, 91, 86, 93))])
    s["ambJungle"] = mx(*[place(blank(2.4), voice(600 + RNG.random() * 600, 900, 0.18, "o", 0.3, 0.2, 18, 0.1, 0.4), RNG.random() * 2.1) for _ in range(5)], filt(noise(2.4), "bp", (3000, 7000)) * 0.08)
    s["ambOwl"] = mx(place(blank(1.6), tone(380, 0.35) * adsr(0.35, 0.05, 0.1, 0.8, 0.1) * 0.5, 0.0), place(blank(1.6), tone(360, 0.5) * adsr(0.5, 0.05, 0.2, 0.8, 0.15) * 0.5, 0.6))
    s["ambThunder"] = verb(mx(crunch(2.5, 30, 900, 0.8, 1.0, 20), thud(60, 25, 2.0, 1.0)), 1.5, 0.4)
    s["ambHum"] = (tone(60, 2.4, "saw") * 0.2 + tone(120, 2.4) * 0.2) * adsr(2.4, 0.6, 1, 1, 0.6) * (0.8 + 0.2 * np.sin(2 * np.pi * 0.7 * tt(2.4)))
    s["ambDesert"] = mx(filt(noise(3.0), "bp", (400, 2500)) * (0.4 + 0.4 * np.sin(2 * np.pi * 0.4 * tt(3.0))) * adsr(3.0, 0.8, 1, 1, 0.8), place(blank(3.0), crunch(0.4, 3000, 9000, 0.3, 0.3, 30), 1.4))
    s["ambIce"] = mx(*[place(blank(2.2), bell(1500 + RNG.random() * 2500, 0.3) * 0.25, RNG.random() * 2.0) for _ in range(5)], place(blank(2.2), sweep(160, 120, 0.8, "saw") * env(0.8, 0.1, 0.3) * 0.2, 0.6))
    s["ambMusic"] = mx(*[place(blank(2.6), (tone(mtof(m), 0.28, "square") * 0.3 + tone(mtof(m + 12), 0.28) * 0.3) * adsr(0.28, 0.01, 0.1, 0.7, 0.05), i * 0.3) for i, m in enumerate((72, 76, 79, 76, 74, 71, 72, 67))])
    return s


if __name__ == "__main__":
    only = set(filter(None, os.environ.get("ISLES_ONLY", "").split(",")))
    for k, y in S().items():
        if only and k not in only: continue
        write(k, y)
