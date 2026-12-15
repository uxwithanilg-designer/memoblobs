"""Featherbolt Wars sound effects, synthesised from scratch (numpy + scipy; no samples, all original): the launcher's
stretch and twang, bird cries and whooshes; wood knocks and splintering, glass and ice shattering, stone crunching and
metal clanging; thuds; bombs, fuses, fire, frost, lightning, drills, dashes, splits, boomerangs, egg drops and the
titan's grow; the Snatchers' squeaks, knockouts, laughs and taunts; splashes; coins, hearts, power-ups, crates,
balloon pops, freed Sky Eggs and the falling crown; cannons, shells and the nest shield; boss horns, hits and
explosions; fort and stage fanfares with a cheering flock, new birds, travel, stars, ticks and the menu sounds.
The music is played live in the game (src/bolt/music.ts).

usage: python scripts/gen_bolt_audio.py [out-dir] [names...]      (default: public/audio/arcade, all sounds)
  Files: sfx_bolt_<name>.mp3 (mono; the game pans and spaces them). Needs ffmpeg on PATH or the imageio-ffmpeg package.
"""
import os
import re
import shutil
import subprocess
import sys
import tempfile
import wave

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

SR = 44100
RNG = np.random.default_rng(20261216)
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
def blank(d): return np.zeros(n_(d))


def env(d, a=0.005, dec=0.2):
    t = tt(d)
    return np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a) / max(dec, 1e-4))


def adsr(d, a, dcy, s, r):
    t = tt(d)
    e = np.where(t < a, t / max(a, 1e-4), s + (1 - s) * np.exp(-(t - a) / max(dcy, 1e-4)))
    return e * np.clip((d - t) / max(r, 1e-4), 0, 1)


def sweep(f0, f1, d, kind="sine", curve="exp"):
    t = tt(d)
    f = f0 * (f1 / f0) ** (t / d) if curve == "exp" else f0 + (f1 - f0) * (t / d)
    ph = 2 * np.pi * np.cumsum(f) / SR
    if kind == "saw": return 2 * ((ph / (2 * np.pi)) % 1) - 1
    if kind == "square": return np.sign(np.sin(ph))
    if kind == "tri": return 2 * np.abs(2 * ((ph / (2 * np.pi)) % 1) - 1) - 1
    return np.sin(ph)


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


def steel(f, d):
    """a steel pan note: a fundamental with a bright octave and a soft twelfth"""
    t = tt(d)
    return (np.sin(2 * np.pi * f * t) + 0.45 * np.sin(2 * np.pi * f * 2.01 * t) * np.exp(-t / (d * 0.3)) + 0.2 * np.sin(2 * np.pi * f * 3.98 * t) * np.exp(-t / (d * 0.12))) * env(d, 0.003, d * 0.45)


def kalimba(f, d):
    t = tt(d)
    return (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t / 0.03)) * env(d, 0.002, d * 0.35)


def uke(m, d):
    """a nylon string: a plucked saw/triangle that darkens fast"""
    f = mtof(m)
    y = sweep(f, f, d, "tri", "lin") * 0.7 + sweep(f * 2.003, f * 2.003, d, "saw", "lin") * 0.3
    t = tt(d)
    lp = filt(y, "lp", 2600) * np.exp(-t / (d * 0.25)) + filt(y, "lp", 900) * np.exp(-t / (d * 0.5)) * 0.6
    return lp * env(d, 0.002, d * 0.5)


def strum(ms, d, gap=0.016, g=0.35):
    y = blank(d + gap * len(ms))
    for i, m in enumerate(ms): place(y, uke(m, d) * g, i * gap)
    return y


def metal(f, d):
    t = tt(d)
    return sum(a * np.sin(2 * np.pi * f * r * t + RNG.random() * 6) * np.exp(-t / (d * k)) for r, a, k in ((1, 1, 0.5), (1.47, 0.7, 0.35), (2.09, 0.5, 0.25), (2.83, 0.4, 0.18), (3.71, 0.3, 0.12)))


def brass(m, d, bright=2800):
    f = mtof(m)
    y = sweep(f * 0.985, f, d, "saw", "lin") * 0.55 + sweep(f * 1.006, f * 1.006, d, "saw", "lin") * 0.45
    return filt(y, "lp", bright) * adsr(d, 0.025, 0.2, 0.72, 0.12)


def synth(m, d, cut=3200):
    f = mtof(m)
    y = sweep(f, f, d, "square", "lin") * 0.4 + sweep(f * 1.01, f * 1.01, d, "saw", "lin") * 0.6
    return filt(y, "lp", cut) * adsr(d, 0.01, 0.15, 0.6, 0.08)


def thud(f0=110, f1=40, d=0.3): return sweep(f0, f1, d) * env(d, 0.002, d * 0.35)
def burst(d, lo, hi, a=0.001, dec=0.03): return filt(noise(d), "bp", (lo, hi)) * env(d, a, dec)


def whoosh(d, f0, f1, g=1.0):
    t = tt(d)
    y = noise(d)
    out = np.zeros_like(y)
    steps = 24
    for k in range(steps):
        a, b = int(len(y) * k / steps), int(len(y) * (k + 1) / steps)
        f = f0 * (f1 / f0) ** (k / steps)
        out[a:b] = filt(y, "bp", (f * 0.6, f * 1.6))[a:b]
    return out * np.sin(np.pi * np.clip(t / d, 0, 1)) ** 1.5 * g


def zap(f0, f1, d, kind="square"): return sweep(f0, f1, d, kind) * env(d, 0.001, d * 0.4)


def place(y, x, at, g=1.0):
    o = int(at * SR)
    if o >= len(y): return y
    k = min(len(x), len(y) - o)
    y[o:o + k] += x[:k] * g
    return y


def verb(y, size=0.6, wet=0.25):
    ir = noise(size) * np.exp(-tt(size) / (size * 0.28))
    ir = filt(ir, "lp", 6000)
    ir /= np.sqrt(np.sum(ir ** 2)) + 1e-9
    w = fftconvolve(y, ir)[: len(y) + n_(size)]
    dry = np.concatenate([y, np.zeros(len(w) - len(y))])
    return dry * (1 - wet) + w * wet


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
    tmp = os.path.join(tempfile.gettempdir(), f"bolt_{name}.wav")
    with wave.open(tmp, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    dst = os.path.join(OUT, f"sfx_bolt_{name}.mp3")
    subprocess.run([ffmpeg(), "-y", "-hide_banner", "-loglevel", "error", "-i", tmp, "-codec:a", "libmp3lame", "-b:a", "96k", "-ac", "1", dst], check=True)
    os.remove(tmp)
    print("sfx", name, round(len(y) / SR, 2), "s", flush=True)


def explosion(d, low=70, bright=2600):
    y = blank(d)
    place(y, thud(low * 1.8, low * 0.5, d * 0.6), 0, 1.2)
    place(y, filt(noise(d), "lp", bright) * env(d, 0.002, d * 0.3), 0, 1.0)
    place(y, filt(noise(d), "lp", 400) * env(d, 0.01, d * 0.5), 0.02, 0.8)
    for k in range(5): place(y, burst(0.05, 1500, 7000, 0.001, 0.02) * 0.3, 0.05 + RNG.random() * d * 0.4)
    return verb(y, 0.7, 0.22)


def arp(ms, step, d, kind="synth", g=0.45):
    y = blank(step * len(ms) + d)
    for i, m in enumerate(ms):
        v = synth(m, d) if kind == "synth" else bell(mtof(m), d, 1.2) if kind == "bell" else steel(mtof(m), d) if kind == "steel" else kalimba(mtof(m), d) if kind == "kalimba" else uke(m, d)
        place(y, v * g, i * step)
    return y


def drop(f0, f1, d, g=1.0):
    """a water drop / bubble pop: a quick rising sine blip"""
    return sweep(f0, f1, d) * env(d, 0.001, d * 0.4) * g


def voice(f0, d, vib=6, formant=(700, 1200), shape=1.0):
    """a small cartoon voice (the Snatchers): a buzzy tone through two formant bands"""
    t = tt(d)
    f = f0 * (1 + 0.04 * np.sin(2 * np.pi * vib * t)) * (1 + shape * 0.25 * np.sin(np.pi * t / d))
    ph = 2 * np.pi * np.cumsum(f) / SR
    src = 2 * ((ph / (2 * np.pi)) % 1) - 1
    y = filt(src, "bp", (formant[0] * 0.7, formant[0] * 1.3)) + filt(src, "bp", (formant[1] * 0.8, formant[1] * 1.25)) * 0.6
    return y * adsr(d, 0.02, 0.12, 0.8, d * 0.3)


def splashy(d, lo=300, hi=3500, drops=6):
    y = blank(d + 0.2)
    place(y, filt(noise(d), "bp", (lo, hi)) * env(d, 0.004, d * 0.3), 0)
    for _ in range(drops): place(y, drop(900 + RNG.random() * 900, 1800 + RNG.random() * 1200, 0.05, 0.3), 0.04 + RNG.random() * d * 0.6)
    return y


def wood(f, d, g=1.0):
    """a wooden knock: a few low resonant modes with a short, woody noise click"""
    t = tt(d)
    modes = sum(a * np.sin(2 * np.pi * f * r * t + RNG.random() * 6) * np.exp(-t / (d * k)) for r, a, k in ((1, 1, 0.28), (2.31, 0.55, 0.16), (3.9, 0.3, 0.09), (5.6, 0.18, 0.05)))
    click = filt(noise(d), "bp", (f * 2, f * 8)) * env(d, 0.0008, 0.012)
    return (modes * 0.7 + click * 0.6) * g


def crack(d, lo=600, hi=5000, n=7):
    """splintering: a cluster of sharp noise snaps"""
    y = blank(d)
    for _ in range(n): place(y, burst(0.03 + RNG.random() * 0.03, lo, hi, 0.0004, 0.01 + RNG.random() * 0.015) * (0.4 + RNG.random() * 0.6), RNG.random() * d * 0.55)
    return y


def shatter(d, base=2600, n=18, bright=1.0):
    """glass or ice breaking: many little bell shards scattered over a hiss"""
    y = blank(d)
    place(y, filt(noise(d), "hp", 3000 * bright) * env(d, 0.002, d * 0.22) * 0.6, 0)
    place(y, burst(0.05, 1500, 9000, 0.0003, 0.02), 0, 0.8)
    for _ in range(n): place(y, bell(base * (0.8 + RNG.random() * 1.6), 0.18 + RNG.random() * 0.25, 1.3 * bright) * (0.06 + RNG.random() * 0.1), RNG.random() * d * 0.5)
    return y


def chirp(f0, f1, d, wob=9, form=(1800, 3600)):
    """a bird call: a quick whistled glide with a trill through two bright formants"""
    t = tt(d)
    f = f0 * (f1 / f0) ** (t / d) * (1 + 0.05 * np.sin(2 * np.pi * wob * t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    src = np.sin(ph) * 0.7 + (2 * ((ph / (2 * np.pi)) % 1) - 1) * 0.3
    y = src * 0.6 + filt(src, "bp", (form[0] * 0.7, form[0] * 1.3)) * 0.5 + filt(src, "bp", (form[1] * 0.8, form[1] * 1.2)) * 0.3
    return y * adsr(d, 0.01, 0.1, 0.85, d * 0.35)


def crowd(n, d, lo=380, hi=900, form=(800, 1900), dur=(0.3, 0.6)):
    y = blank(d)
    for _ in range(n): place(y, voice(lo + RNG.random() * (hi - lo), dur[0] + RNG.random() * (dur[1] - dur[0]), 7, (form[0] + RNG.random() * 300, form[1] + RNG.random() * 600), 1.0) * 0.25, RNG.random() * (d - dur[1]))
    return y


def horn(m, d, bright=1800):
    return brass(m, d, bright) + brass(m - 12, d, bright * 0.6) * 0.5


S = {}
# ---------------------------------------------------------------- menus
y = blank(0.09); place(y, wood(900, 0.08, 0.5), 0); place(y, burst(0.02, 2500, 8000, 0.0005, 0.005), 0, 0.25); S["tap"] = y
y = blank(0.45); place(y, whoosh(0.32, 500, 2600, 0.6), 0); place(y, chirp(1500, 2400, 0.16), 0.14, 0.25); S["open"] = y
y = blank(0.6); place(y, steel(mtof(84), 0.4) * 0.45, 0); place(y, steel(mtof(91), 0.45) * 0.4, 0.08); place(y, bell(mtof(96), 0.3) * 0.12, 0.08); S["buy"] = y
y = blank(0.5); place(y, whoosh(0.22, 700, 2600, 0.45), 0); place(y, strum([67, 71, 74, 79], 0.3, 0.012, 0.35), 0.06); place(y, wood(420, 0.15, 0.4), 0.05); S["equip"] = y
S["upgrade"] = verb(arp([67, 72, 76, 79, 84, 88], 0.05, 0.25, "steel", 0.42), 0.4, 0.2)
y = blank(1.5); place(y, whoosh(0.5, 300, 2400, 0.5), 0); place(y, horn(60, 0.5) * 0.3, 0.3); place(y, horn(67, 0.8) * 0.3, 0.62); place(y, strum([60, 64, 67, 72], 0.7, 0.02, 0.35), 0.62); place(y, chirp(1800, 2900, 0.25), 0.7, 0.2); S["start"] = verb(y, 0.6, 0.25)
# ---------------------------------------------------------------- the launcher and the birds
t = tt(0.55); y = (np.sin(2 * np.pi * np.cumsum(90 + 140 * (t / 0.55)) / SR) * 0.4 + filt(noise(0.55), "bp", (700, 2200)) * 0.25) * adsr(0.55, 0.05, 0.3, 0.8, 0.1) * (1 + 0.3 * np.sin(2 * np.pi * 23 * t)); S["stretch"] = y * 0.7
y = blank(0.7); place(y, sweep(220, 80, 0.14) * env(0.14, 0.001, 0.06), 0, 0.9); place(y, filt(sweep(160, 160, 0.4, "saw", "lin"), "lp", 900) * env(0.4, 0.001, 0.1) * (1 + np.sin(2 * np.pi * 34 * tt(0.4))) * 0.3, 0); place(y, whoosh(0.4, 500, 2200, 0.6), 0.03); S["launch"] = y
S["whoosh"] = whoosh(0.45, 260, 2200, 0.8)
y = blank(0.7); place(y, chirp(1100, 2200, 0.22, 11), 0); place(y, chirp(2200, 1500, 0.32, 7), 0.2); S["cry"] = verb(y, 0.3, 0.12)
y = blank(0.8); place(y, voice(620, 0.5, 8, (900, 2400), 1.4) * 0.6, 0); place(y, chirp(1500, 2600, 0.18, 14), 0.02, 0.4); S["cry2"] = verb(y, 0.3, 0.12)
# ---------------------------------------------------------------- materials
y = blank(0.3); place(y, wood(240, 0.25), 0); place(y, thud(160, 80, 0.12) * 0.5, 0); S["wood_hit"] = y
y = blank(0.9); place(y, wood(200, 0.4), 0); place(y, crack(0.5, 500, 4500, 9), 0.01); place(y, wood(330, 0.3, 0.6), 0.08); place(y, filt(noise(0.5), "lp", 1500) * env(0.5, 0.005, 0.12) * 0.4, 0); S["wood_break"] = verb(y, 0.4, 0.15)
S["glass_break"] = verb(shatter(0.9, 2800, 22, 1.2), 0.5, 0.2)
y = shatter(0.8, 1700, 14, 0.8); place(y, crack(0.4, 800, 6000, 6) * 0.7, 0); place(y, thud(220, 110, 0.1) * 0.4, 0); S["ice_break"] = verb(y, 0.6, 0.25)
y = blank(0.4); place(y, thud(130, 55, 0.25) * 0.9, 0); place(y, filt(noise(0.2), "bp", (300, 1800)) * env(0.2, 0.001, 0.04) * 0.6, 0); S["stone_hit"] = y
y = blank(1.2); place(y, thud(110, 40, 0.5), 0); [place(y, filt(noise(0.25), "bp", (200 + RNG.random() * 300, 1200 + RNG.random() * 1500)) * env(0.25, 0.002, 0.06) * 0.5, RNG.random() * 0.5) for _ in range(9)]; place(y, filt(noise(1.0), "lp", 700) * env(1.0, 0.01, 0.35) * 0.5, 0.02); S["stone_break"] = verb(y, 0.6, 0.2)
y = blank(0.5); place(y, metal(520, 0.45) * 0.45, 0); place(y, thud(200, 90, 0.1) * 0.5, 0); place(y, burst(0.02, 3000, 9000, 0.0003, 0.006) * 0.4, 0); S["metal_hit"] = y
y = blank(1.3); place(y, metal(340, 0.9) * 0.4, 0); place(y, metal(610, 0.7) * 0.3, 0.06); [place(y, metal(800 + RNG.random() * 900, 0.2) * 0.12, 0.1 + RNG.random() * 0.6) for _ in range(7)]; place(y, thud(130, 50, 0.3) * 0.7, 0); S["metal_break"] = verb(y, 0.6, 0.2)
y = blank(0.3); place(y, thud(140, 60, 0.2) * 0.9, 0); place(y, filt(noise(0.1), "lp", 900) * env(0.1, 0.001, 0.03) * 0.5, 0); S["thud"] = y
# ---------------------------------------------------------------- bombs and tricks
S["boom"] = explosion(1.1, 62, 2800)
y = explosion(2.2, 42, 2200); place(y, filt(noise(2.0), "lp", 300) * env(2.0, 0.05, 0.8) * 0.5, 0.1); S["boom_big"] = y
y = filt(noise(1.0), "hp", 3500) * (0.5 + 0.5 * np.abs(np.sin(2 * np.pi * 13 * tt(1.0)))) * adsr(1.0, 0.02, 0.4, 0.8, 0.1) * 0.5; S["fuse"] = y
y = blank(1.1); place(y, filt(noise(1.0), "bp", (300, 2400)) * adsr(1.0, 0.05, 0.4, 0.7, 0.3) * 0.5, 0); [place(y, burst(0.03, 1200, 6000, 0.0005, 0.01) * 0.35, RNG.random() * 0.9) for _ in range(16)]; place(y, sweep(140, 70, 0.6) * env(0.6, 0.01, 0.25) * 0.5, 0); S["fire"] = y
y = blank(1.3); place(y, sweep(2600, 600, 0.5, "tri") * env(0.5, 0.005, 0.2) * 0.3, 0); [place(y, bell(mtof(96 + k * 2), 0.6, 1.4) * 0.18, 0.05 + k * 0.05) for k in range(5)]; place(y, filt(noise(0.9), "hp", 3000) * env(0.9, 0.01, 0.35) * 0.4, 0); place(y, crack(0.4, 1500, 8000, 5) * 0.5, 0.15); S["freeze"] = verb(y, 0.8, 0.35)
y = blank(0.8); [place(y, burst(0.02, 2500, 12000, 0.0003, 0.006) * (0.5 + RNG.random() * 0.5), RNG.random() * 0.45) for _ in range(18)]; place(y, sweep(1800, 500, 0.4, "square") * env(0.4, 0.003, 0.12) * 0.16, 0); place(y, thud(160, 60, 0.3) * 0.5, 0.02); S["zap"] = verb(y, 0.4, 0.15)
t = tt(0.8); f = 180 + 60 * np.sin(2 * np.pi * 40 * t); y = np.tanh(np.sin(2 * np.pi * np.cumsum(f) / SR) * 2.5) * 0.35 * adsr(0.8, 0.03, 0.3, 0.8, 0.15); place(y, filt(noise(0.8), "bp", (900, 4000)) * 0.2 * adsr(0.8, 0.03, 0.3, 0.8, 0.15), 0); S["drill"] = y
y = blank(0.6); place(y, whoosh(0.4, 900, 4200, 0.9), 0); place(y, sweep(500, 1600, 0.2, "tri") * env(0.2, 0.002, 0.08) * 0.3, 0); S["dash"] = y
y = blank(0.6); place(y, drop(700, 1400, 0.07, 0.6), 0); [place(y, chirp(1600 + k * 300, 2600 + k * 300, 0.14), 0.04 + k * 0.05, 0.3) for k in range(3)]; place(y, whoosh(0.3, 800, 3000, 0.4), 0.02); S["split"] = y
t = tt(0.9); y = whoosh(0.9, 500, 1400, 0.7) * (0.6 + 0.4 * np.sin(2 * np.pi * 7 * t)); place(y, sweep(900, 500, 0.6, "tri") * env(0.6, 0.01, 0.3) * 0.1, 0.1); S["boomerang"] = y
y = blank(0.5); place(y, chirp(2000, 900, 0.18, 4), 0, 0.4); place(y, whoosh(0.35, 1500, 400, 0.5), 0.08); S["drop"] = y
y = blank(0.9); place(y, sweep(150, 600, 0.6, "saw") * adsr(0.6, 0.3, 0.2, 0.8, 0.1) * 0.25, 0); place(y, voice(300, 0.5, 4, (600, 1400), 1.6) * 0.4, 0.2); place(y, thud(90, 40, 0.3) * 0.6, 0.55); S["grow"] = verb(y, 0.5, 0.2)
# ---------------------------------------------------------------- the Snatchers
y = blank(0.4); place(y, voice(380, 0.22, 0, (700, 1700), -0.8) * 0.6, 0); place(y, thud(200, 80, 0.12) * 0.4, 0); S["foe_hurt"] = y
y = blank(1.0); place(y, voice(460, 0.35, 10, (800, 1900), -1.2) * 0.6, 0); place(y, drop(400, 1200, 0.1, 0.4), 0.3); place(y, whoosh(0.3, 900, 2600, 0.3), 0.32); [place(y, bell(mtof(91 - k * 3), 0.2, 1.2) * 0.1, 0.45 + k * 0.07) for k in range(3)]; S["foe_ko"] = verb(y, 0.4, 0.15)
y = blank(1.0); [place(y, voice(330 - k * 14, 0.12, 0, (700, 1600), 0.8) * 0.6, k * 0.13) for k in range(6)]; S["laugh"] = verb(y, 0.3, 0.15)
y = blank(0.8); place(y, voice(300, 0.3, 4, (650, 1500), 1.0) * 0.5, 0); place(y, voice(360, 0.3, 4, (700, 1700), -1.0) * 0.5, 0.32); S["taunt"] = verb(y, 0.3, 0.15)
S["splash"] = verb(splashy(0.8, 300, 3200, 8), 0.4, 0.2)
# ---------------------------------------------------------------- loot
y = blank(0.32); place(y, steel(mtof(91), 0.25) * 0.5, 0); place(y, steel(mtof(98), 0.25) * 0.4, 0.05); S["coin"] = y
y = blank(0.8); [place(y, steel(mtof(86 + (i % 4) * 3), 0.25) * 0.3, i * 0.05) for i in range(10)]; S["coins"] = verb(y, 0.4, 0.2)
S["heart"] = verb(arp([72, 76, 79, 84, 88], 0.07, 0.45, "kalimba", 0.5), 0.5, 0.25)
y = arp([62, 66, 69, 74, 78, 81, 86], 0.04, 0.16, "steel", 0.4); place(y, whoosh(0.32, 600, 3400, 0.3), 0); S["power"] = verb(y, 0.4, 0.2)
y = blank(0.8); place(y, wood(260, 0.3), 0); place(y, crack(0.35, 600, 4500, 6), 0.01); place(y, arp([79, 84, 88], 0.05, 0.3, "bell", 0.25), 0.18); S["crate"] = verb(y, 0.4, 0.2)
y = blank(0.25); place(y, drop(500, 1300, 0.06, 0.8), 0); place(y, burst(0.04, 1000, 6000, 0.0005, 0.012) * 0.6, 0); S["pop"] = y
y = blank(1.6); place(y, sweep(300, 1400, 0.5, "tri") * adsr(0.5, 0.3, 0.1, 0.8, 0.1) * 0.15, 0); place(y, arp([72, 76, 79, 84, 88, 91], 0.07, 0.7, "bell", 0.3), 0.25); place(y, chirp(1800, 2800, 0.2), 0.8, 0.25); place(y, chirp(2000, 3000, 0.2), 1.0, 0.2); S["egg_free"] = verb(y, 0.8, 0.3)
y = blank(1.2); place(y, metal(880, 0.6) * 0.3, 0); place(y, metal(660, 0.6) * 0.25, 0.12); place(y, thud(160, 70, 0.2) * 0.6, 0); place(y, arp([67, 72, 76, 79, 84], 0.06, 0.5, "bell", 0.3), 0.25); S["crown"] = verb(y, 0.6, 0.25)
# ---------------------------------------------------------------- cannons and shells
y = blank(0.8); place(y, thud(150, 48, 0.32), 0, 1.1); place(y, filt(noise(0.32), "lp", 1200) * env(0.32, 0.002, 0.08) * 0.8, 0); place(y, whoosh(0.4, 1400, 500, 0.3), 0.08); S["cannon"] = verb(y, 0.4, 0.15)
y = blank(1.0); place(y, whoosh(0.25, 2400, 800, 0.4), 0); place(y, explosion(0.8, 80, 2200) * 0.7, 0.2); S["shell"] = y
y = blank(1.1); place(y, arp([76, 83, 88, 95], 0.05, 0.5, "bell", 0.3), 0); place(y, sweep(400, 1600, 0.3, "tri") * env(0.3, 0.01, 0.12) * 0.2, 0); place(y, metal(1200, 0.3) * 0.12, 0); S["shield"] = verb(y, 0.7, 0.3)
# ---------------------------------------------------------------- bosses
y = blank(2.6); place(y, horn(36, 2.0, 850) * 0.7, 0); place(y, horn(43, 2.0, 850) * 0.4, 0.05); place(y, sweep(50, 34, 2.2) * adsr(2.2, 0.2, 0.6, 0.8, 0.4) * 0.6, 0); place(y, thud(80, 26, 0.9), 0, 0.85); place(y, thud(80, 26, 0.9), 0.9, 0.7); place(y, voice(200, 1.0, 5, (450, 1000), 0.8) * 0.35, 1.2); S["boss"] = verb(y, 1.0, 0.3)
y = blank(0.5); place(y, metal(420, 0.35) * 0.45, 0); place(y, thud(180, 60, 0.2) * 0.8, 0); place(y, burst(0.05, 900, 5000, 0.001, 0.02) * 0.5, 0); place(y, voice(260, 0.2, 0, (500, 1200), -0.6) * 0.25, 0.05); S["boss_hit"] = y
y = blank(2.8); place(y, explosion(1.6, 48, 2600), 0); [place(y, metal(300 + RNG.random() * 500, 0.4) * 0.18, 0.2 + k * 0.15) for k in range(6)]; place(y, sweep(500, 80, 1.2, "saw") * env(1.2, 0.01, 0.5) * 0.15, 0.1); place(y, arp([72, 76, 79, 84, 88], 0.08, 0.5, "steel", 0.3), 1.3); place(y, crowd(7, 1.2, 1100, 1800, (1800, 3400), (0.15, 0.3)) * 0.6, 1.4); S["boss_down"] = verb(y, 1.0, 0.3)
# ---------------------------------------------------------------- flow
y = blank(1.3); place(y, horn(62, 0.35) * 0.3, 0); place(y, horn(67, 0.6) * 0.3, 0.3); place(y, thud(120, 50, 0.3) * 0.5, 0.3); place(y, chirp(1500, 2500, 0.2), 0.32, 0.25); S["fort_start"] = verb(y, 0.6, 0.2)
y = blank(2.2); place(y, arp([67, 72, 76, 79, 84], 0.07, 0.4, "steel", 0.42), 0); place(y, strum([60, 64, 67, 72, 76], 0.9, 0.02, 0.35), 0.4); [place(y, horn(m, 0.9, 2600) * 0.18, 0.4) for m in (72, 76, 79)]; place(y, crowd(8, 1.3, 1200, 2000, (1900, 3500), (0.12, 0.28)) * 0.55, 0.5); S["fort_clear"] = verb(y, 0.8, 0.3)
y = blank(1.4); place(y, arp([64, 60, 57, 52], 0.13, 0.4, "synth", 0.4), 0); place(y, voice(330, 0.6, 3, (700, 1500), -1.0) * 0.2, 0.55); S["fail"] = verb(y, 0.5, 0.2)
y = blank(3.0); place(y, arp([60, 64, 67, 72, 76, 79], 0.08, 0.35, "steel", 0.4), 0); place(y, strum([60, 64, 67, 72, 76], 1.3, 0.02, 0.4), 0.55); [place(y, horn(m, 1.3, 3000) * 0.2, 0.55) for m in (72, 76, 79)]; place(y, thud(110, 45, 0.5) * 0.6, 0.55); [place(y, bell(mtof(96 + k * 2), 0.5, 1.3) * 0.12, 0.6 + k * 0.08) for k in range(6)]; place(y, crowd(10, 1.6, 1200, 2100, (1900, 3600), (0.12, 0.3)) * 0.6, 0.7); S["stage_clear"] = verb(y, 0.9, 0.3)
y = blank(1.6); place(y, sweep(300, 1200, 0.4, "tri") * env(0.4, 0.2, 0.1) * 0.15, 0); place(y, chirp(1300, 2600, 0.3, 10), 0.3, 0.5); place(y, arp([72, 79, 84, 88, 91], 0.06, 0.5, "kalimba", 0.35), 0.45); S["new_bird"] = verb(y, 0.7, 0.3)
y = blank(2.0); place(y, whoosh(1.6, 250, 1800, 0.8), 0); [place(y, chirp(1400 + RNG.random() * 900, 2200 + RNG.random() * 900, 0.15, 12), 0.3 + k * 0.22, 0.15) for k in range(5)]; S["travel"] = y
y = blank(0.6); place(y, bell(mtof(98), 0.45, 1.6) * 0.4, 0); place(y, sweep(1800, 3600, 0.25, "tri") * env(0.25, 0.005, 0.1) * 0.1, 0); [place(y, bell(mtof(103 + k * 2), 0.25, 1.4) * 0.12, 0.05 + k * 0.04) for k in range(3)]; S["star"] = verb(y, 0.5, 0.3)
y = blank(0.08); place(y, kalimba(mtof(96), 0.06) * 0.6, 0); S["tick"] = y
y = blank(0.7); place(y, drop(600, 1300, 0.07, 0.5), 0); place(y, chirp(1800, 2900, 0.16, 12), 0.03, 0.3); place(y, steel(mtof(91), 0.3) * 0.35, 0.1); place(y, steel(mtof(96), 0.3) * 0.3, 0.16); S["bonus"] = verb(y, 0.4, 0.2)

src = open(os.path.join(HERE, "..", "src", "bolt", "sound.ts"), encoding="utf-8").read()
arr = src[src.index("export const BOLT_SFX = ["): src.index("] as const;")]
names = re.findall(r'"([a-z0-9_]+)"', arr)
missing = [n for n in names if n not in S]
assert not missing, missing
only = sys.argv[2:] if len(sys.argv) > 2 else None
for n in names:
    if only and n not in only: continue
    write(n, S[n])
print("done:", len(names), "sounds")
