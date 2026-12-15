"""Wishwater Isles sound effects, synthesised from scratch (numpy + scipy; no samples, all original): steel-drum coins,
gems and Wish Pearls, power-up arpeggios, snack-shack bells, hammering and a house popping up, treasure chests,
spades in the sand, cages bursting open and cheering islanders; jumps, double jumps, landings, splashes, getting hurt,
knock-outs and the respawn bubble; every blaster (water popper, bubbles, seed gatling, starfish scatter, coconut cannon,
firework rockets, zap conch, rainbow beam, pineapple mortar, comet caster), hits, splats, clanks and the bubble shield;
bombs (coconut, jelly, frost, thunder, wish nova); the Rummage Gang's chitters, squeaks, slingshots, lit fuses, go-karts,
junk tanks, gliders, burrowing and cheeky laughs; fishing (cast, bite, reel, catch, snapped line); phase and stage
fanfares, the colour wave, warnings, the boss's arrival, hits, slams, lasers and crash, a tick, and the menu sounds.
The music is played live in the game (src/wish/music.ts).

usage: python scripts/gen_wish_audio.py [out-dir]          (default: public/audio/arcade)
  Files: sfx_wish_<name>.mp3 (mono; the game pans and spaces them). Needs ffmpeg on PATH or the imageio-ffmpeg package.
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
RNG = np.random.default_rng(20261215)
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
    tmp = os.path.join(tempfile.gettempdir(), f"wish_{name}.wav")
    with wave.open(tmp, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    dst = os.path.join(OUT, f"sfx_wish_{name}.mp3")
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
    """a small cartoon voice (the raccoons): a buzzy tone through two formant bands"""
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


S = {}
# ---------------------------------------------------------------- menus
y = blank(0.08); place(y, drop(900, 1500, 0.05, 0.6), 0); place(y, burst(0.02, 2500, 8000, 0.0005, 0.005), 0, 0.3); S["tap"] = y
y = blank(0.4); place(y, whoosh(0.3, 500, 2600, 0.6), 0); place(y, kalimba(mtof(84), 0.25) * 0.3, 0.12); S["open"] = y
y = blank(0.6); place(y, steel(mtof(84), 0.4) * 0.45, 0); place(y, steel(mtof(91), 0.45) * 0.4, 0.08); place(y, bell(mtof(96), 0.3) * 0.12, 0.08); S["buy"] = y
y = blank(0.45); place(y, whoosh(0.22, 700, 2600, 0.45), 0); place(y, strum([67, 71, 74, 79], 0.3, 0.012, 0.35), 0.06); S["equip"] = y
S["upgrade"] = verb(arp([67, 72, 76, 79, 84, 88], 0.05, 0.25, "steel", 0.42), 0.4, 0.2)
y = blank(1.3); place(y, whoosh(0.5, 300, 2400, 0.5), 0); place(y, strum([60, 64, 67, 72], 0.6, 0.02, 0.4), 0.32); place(y, strum([65, 69, 72, 77], 0.6, 0.02, 0.4), 0.62); place(y, bell(mtof(96), 0.6, 1.3) * 0.15, 0.62); S["start"] = verb(y, 0.6, 0.25)
# ---------------------------------------------------------------- pickups, jobs and islanders
y = blank(0.32); place(y, steel(mtof(91), 0.25) * 0.5, 0); place(y, steel(mtof(98), 0.25) * 0.4, 0.05); S["coin"] = y
y = blank(0.8); [place(y, steel(mtof(86 + (i % 4) * 3), 0.25) * 0.3, i * 0.05) for i in range(10)]; S["coins"] = verb(y, 0.4, 0.2)
y = blank(0.55); place(y, bell(mtof(96), 0.4, 1.5) * 0.4, 0); place(y, bell(mtof(103), 0.4, 1.5) * 0.3, 0.06); place(y, sweep(2400, 4800, 0.2, "tri") * env(0.2, 0.01, 0.08) * 0.08, 0); S["gem"] = y
S["heart"] = verb(arp([72, 76, 79, 84, 88], 0.07, 0.45, "kalimba", 0.5), 0.5, 0.25)
y = arp([62, 66, 69, 74, 78, 81, 86], 0.04, 0.16, "steel", 0.4); place(y, whoosh(0.32, 600, 3400, 0.3), 0); S["power"] = verb(y, 0.4, 0.2)
y = blank(0.6); place(y, bell(mtof(98), 0.45, 1.6) * 0.4, 0); place(y, sweep(1800, 3600, 0.25, "tri") * env(0.25, 0.005, 0.1) * 0.1, 0); [place(y, bell(mtof(103 + k * 2), 0.25, 1.4) * 0.12, 0.05 + k * 0.04) for k in range(3)]; S["star"] = verb(y, 0.5, 0.3)
y = blank(2.0); place(y, sweep(300, 1400, 0.6, "tri") * adsr(0.6, 0.4, 0.1, 0.8, 0.1) * 0.15, 0); place(y, arp([72, 76, 79, 84, 88, 91, 96], 0.07, 0.8, "bell", 0.32), 0.3); place(y, filt(noise(1.2), "hp", 5000) * adsr(1.2, 0.4, 0.3, 0.5, 0.4) * 0.08, 0.3); S["pearl"] = verb(y, 1.0, 0.35)
y = blank(0.3); place(y, drop(500, 1100, 0.08, 0.6), 0); place(y, kalimba(mtof(81), 0.2) * 0.4, 0.04); S["item"] = y
y = blank(0.9); place(y, bell(mtof(88), 0.6, 1.2) * 0.4, 0); place(y, bell(mtof(93), 0.6, 1.2) * 0.35, 0.1); place(y, steel(mtof(100), 0.4) * 0.3, 0.2); S["serve"] = verb(y, 0.5, 0.25)
y = blank(1.0); place(y, bell(mtof(91), 0.9, 1.4) * 0.5, 0); place(y, bell(mtof(91), 0.9, 1.4) * 0.3, 0.16); S["bell"] = verb(y, 0.5, 0.25)
y = blank(0.35); place(y, thud(320, 160, 0.1) * 0.8, 0); place(y, burst(0.05, 1500, 6000, 0.0005, 0.02) * 0.6, 0); place(y, metal(900, 0.12) * 0.12, 0); S["build"] = y
y = blank(1.4); place(y, thud(140, 50, 0.35) * 0.8, 0); [place(y, burst(0.04, 800, 5000, 0.001, 0.015) * 0.4, k * 0.07) for k in range(4)]; place(y, strum([60, 64, 67, 72, 76], 0.6, 0.02, 0.35), 0.3); place(y, arp([79, 84, 88], 0.06, 0.35, "bell", 0.3), 0.55); S["built"] = verb(y, 0.6, 0.25)
y = blank(1.4); place(y, metal(320, 0.3) * 0.25, 0); place(y, thud(160, 70, 0.2) * 0.6, 0); place(y, sweep(400, 1600, 0.3, "tri") * env(0.3, 0.01, 0.15) * 0.2, 0.15); place(y, arp([76, 79, 84, 88, 91, 96], 0.05, 0.45, "bell", 0.32), 0.25); S["chest"] = verb(y, 0.7, 0.3)
y = blank(0.3); place(y, filt(noise(0.2), "bp", (500, 3000)) * env(0.2, 0.004, 0.06) * 0.8, 0); place(y, thud(180, 90, 0.1) * 0.4, 0); S["dig"] = y
y = blank(0.9); place(y, metal(700, 0.4) * 0.35, 0); place(y, burst(0.1, 1000, 6000, 0.001, 0.04) * 0.6, 0); place(y, thud(160, 60, 0.25) * 0.7, 0); place(y, arp([72, 76, 79, 84], 0.06, 0.3, "kalimba", 0.35), 0.2); S["cage"] = verb(y, 0.5, 0.2)
y = blank(1.4); [place(y, voice(400 + RNG.random() * 500, 0.35 + RNG.random() * 0.3, 7, (700 + RNG.random() * 400, 1800 + RNG.random() * 800), 1.2) * 0.25, RNG.random() * 0.5) for _ in range(9)]; [place(y, burst(0.02, 1500, 5000, 0.001, 0.01) * 0.25, RNG.random() * 1.1) for _ in range(20)]; S["cheer"] = verb(y, 0.6, 0.3)
# ---------------------------------------------------------------- the hero
y = blank(0.3); place(y, sweep(260, 620, 0.18, "tri") * env(0.18, 0.004, 0.08) * 0.5, 0); place(y, whoosh(0.18, 600, 1800, 0.3), 0); S["jump"] = y
y = blank(0.4); place(y, sweep(420, 1100, 0.22, "tri") * env(0.22, 0.004, 0.1) * 0.45, 0); place(y, drop(800, 1600, 0.06, 0.4), 0.02); place(y, whoosh(0.25, 900, 3000, 0.35), 0); S["jump2"] = y
y = blank(0.3); place(y, thud(150, 60, 0.15) * 0.8, 0); place(y, filt(noise(0.12), "bp", (300, 2000)) * env(0.12, 0.002, 0.04) * 0.5, 0); S["land"] = y
S["splash"] = verb(splashy(0.8, 300, 3200, 8), 0.4, 0.2)
y = blank(0.4); place(y, voice(520, 0.22, 0, (800, 2000), -0.8) * 0.6, 0); place(y, thud(200, 80, 0.15) * 0.6, 0); place(y, burst(0.04, 800, 4000, 0.001, 0.015) * 0.4, 0); S["hurt"] = y
y = blank(1.4); place(y, sweep(700, 120, 0.9, "tri") * env(0.9, 0.01, 0.4) * 0.45, 0); place(y, thud(120, 40, 0.4) * 0.8, 0.5); [place(y, bell(mtof(96 - k * 3), 0.25, 1.2) * 0.12, 0.6 + k * 0.08) for k in range(4)]; S["ko"] = verb(y, 0.6, 0.25)
y = blank(1.0); [place(y, drop(400 + k * 120, 900 + k * 200, 0.08, 0.3), k * 0.05) for k in range(6)]; place(y, arp([72, 79, 84], 0.06, 0.35, "bell", 0.3), 0.3); S["respawn"] = verb(y, 0.6, 0.3)
S["whoosh"] = whoosh(0.4, 260, 2000, 0.8)
y = blank(0.5); place(y, sweep(180, 720, 0.3, "sine") * env(0.3, 0.003, 0.15) * 0.7, 0); place(y, sweep(240, 900, 0.2, "tri") * env(0.2, 0.003, 0.08) * 0.3, 0); S["bounce"] = y
# ---------------------------------------------------------------- blasters
y = blank(0.2); place(y, drop(500, 1300, 0.06, 0.8), 0); place(y, burst(0.04, 1000, 5000, 0.0005, 0.012) * 0.5, 0); place(y, thud(260, 140, 0.06) * 0.4, 0); S["pop"] = y
y = blank(0.3); [place(y, drop(600 + RNG.random() * 600, 1400 + RNG.random() * 800, 0.06, 0.45), k * 0.03) for k in range(4)]; S["bubble"] = y
y = blank(0.12); place(y, burst(0.03, 1500, 7000, 0.0003, 0.008) * 0.7, 0); place(y, thud(300, 180, 0.04) * 0.4, 0); S["seed"] = y
y = blank(0.4); [place(y, burst(0.05, 700, 6000, 0.0005, 0.02) * 0.55, i * 0.012) for i in range(5)]; place(y, whoosh(0.25, 1200, 3200, 0.4), 0); place(y, thud(180, 70, 0.15) * 0.7, 0); S["scatter"] = y
y = blank(0.7); place(y, thud(150, 50, 0.3), 0, 1.1); place(y, filt(noise(0.3), "lp", 1200) * env(0.3, 0.002, 0.08) * 0.8, 0); place(y, drop(250, 120, 0.15, 0.4), 0.02); S["cannon"] = verb(y, 0.4, 0.15)
y = blank(1.0); place(y, burst(0.06, 500, 3500, 0.001, 0.03) * 0.8, 0); place(y, filt(noise(0.8), "bp", (900, 3500)) * adsr(0.8, 0.04, 0.3, 0.5, 0.3) * 0.45, 0.02); place(y, sweep(600, 2400, 0.6, "tri") * env(0.6, 0.02, 0.3) * 0.12, 0.02); S["rocket"] = y
y = blank(0.5); [place(y, burst(0.02, 2500, 12000, 0.0003, 0.006) * (0.5 + RNG.random() * 0.5), RNG.random() * 0.3) for _ in range(14)]; place(y, sweep(1600, 600, 0.3, "square") * env(0.3, 0.003, 0.1) * 0.14, 0); S["zap"] = y
y = blank(0.6); place(y, sweep(2400, 900, 0.3, "saw") * env(0.3, 0.002, 0.12) * 0.25, 0); [place(y, bell(mtof(91 + k * 4), 0.3, 1.5) * 0.12, k * 0.025) for k in range(5)]; place(y, filt(noise(0.4), "hp", 4000) * env(0.4, 0.004, 0.12) * 0.2, 0); S["beam"] = verb(y, 0.4, 0.2)
y = blank(0.8); place(y, thud(170, 70, 0.25), 0, 1.0); place(y, sweep(260, 900, 0.6, "tri") * env(0.6, 0.01, 0.25) * 0.25, 0.04); S["mortar"] = y
y = blank(0.8); place(y, whoosh(0.4, 900, 4000, 0.5), 0); place(y, bell(mtof(96), 0.4, 1.6) * 0.25, 0); place(y, sweep(1200, 3000, 0.3, "tri") * env(0.3, 0.005, 0.1) * 0.12, 0); S["comet"] = verb(y, 0.5, 0.25)
y = blank(0.3); place(y, drop(900, 400, 0.08, 0.6), 0); place(y, burst(0.05, 800, 4500, 0.001, 0.02) * 0.6, 0); place(y, thud(220, 90, 0.1) * 0.6, 0); S["hit"] = y
S["splat"] = splashy(0.35, 400, 4000, 4)
y = blank(0.35); place(y, metal(1100, 0.25) * 0.4, 0); place(y, burst(0.03, 2000, 8000, 0.0005, 0.01) * 0.5, 0); S["clank"] = y
y = blank(1.1); place(y, arp([76, 83, 88, 95], 0.05, 0.5, "bell", 0.3), 0); [place(y, drop(600 + k * 150, 1500 + k * 200, 0.07, 0.25), k * 0.06) for k in range(5)]; S["shield"] = verb(y, 0.7, 0.3)
# ---------------------------------------------------------------- bombs
S["throw"] = whoosh(0.32, 400, 1500, 0.8)
S["boom"] = explosion(1.0, 65, 2800)
S["boom_big"] = explosion(2.0, 45, 2100)
y = blank(1.0); place(y, explosion(0.6, 90, 2000) * 0.6, 0); place(y, splashy(0.7, 200, 2200, 10) * 0.8, 0.02); place(y, sweep(500, 150, 0.4, "sine") * env(0.4, 0.01, 0.2) * 0.4, 0.05); S["jelly"] = y
y = blank(1.3); place(y, sweep(2600, 600, 0.5, "tri") * env(0.5, 0.005, 0.2) * 0.3, 0); [place(y, bell(mtof(96 + k * 2), 0.6, 1.4) * 0.18, 0.05 + k * 0.05) for k in range(5)]; place(y, filt(noise(0.9), "hp", 3000) * env(0.9, 0.01, 0.35) * 0.4, 0); S["freeze"] = verb(y, 0.8, 0.35)
y = blank(1.6); [place(y, burst(0.03, 2000, 12000, 0.0002, 0.01) * (0.6 + RNG.random() * 0.4), RNG.random() * 0.15) for _ in range(12)]; place(y, explosion(1.3, 50, 3200), 0.05); S["thunder"] = y
y = blank(2.4); place(y, sweep(200, 1400, 0.4, "saw") * adsr(0.4, 0.35, 0.05, 0.9, 0.02) * 0.2, 0); place(y, explosion(2.0, 40, 3000), 0.35); place(y, arp([84, 88, 91, 96], 0.06, 0.8, "bell", 0.2), 0.4); S["nova"] = y
# ---------------------------------------------------------------- the Rummage Gang
y = blank(0.5); [place(y, voice(780 + RNG.random() * 260, 0.06, 0, (1100, 2600), 0.6) * 0.6, k * 0.07) for k in range(5)]; S["chitter"] = y
y = voice(1100, 0.18, 0, (1400, 3000), 1.4) * 0.7; S["squeak"] = y
y = blank(0.45); place(y, sweep(180, 90, 0.08, "sine") * env(0.08, 0.001, 0.04) * 0.6, 0); place(y, whoosh(0.3, 800, 2400, 0.5), 0.03); S["sling"] = y
y = filt(noise(0.9), "hp", 3500) * (0.5 + 0.5 * np.abs(np.sin(2 * np.pi * 13 * tt(0.9)))) * adsr(0.9, 0.02, 0.4, 0.8, 0.1) * 0.5; S["fuse"] = y
t = tt(0.9); f = 70 + 30 * np.sin(2 * np.pi * 3 * t) + np.linspace(0, 40, n_(0.9)); ph = 2 * np.pi * np.cumsum(f) / SR; y = np.tanh(np.sin(ph) * 3 + np.sin(ph * 2) * 1.5) * 0.4 * adsr(0.9, 0.05, 0.3, 0.8, 0.2); place(y, filt(noise(0.9), "bp", (300, 1500)) * 0.15, 0); S["kart"] = y
y = blank(1.4); t = tt(1.2); f = 45 + 6 * np.sin(2 * np.pi * 5 * t); ph = 2 * np.pi * np.cumsum(f) / SR; place(y, np.tanh((2 * ((ph / (2 * np.pi)) % 1) - 1) * 3) * adsr(1.2, 0.1, 0.4, 0.8, 0.3) * 0.5, 0); [place(y, metal(300 + RNG.random() * 200, 0.15) * 0.15, k * 0.18) for k in range(6)]; S["tank"] = y
S["glide"] = whoosh(0.9, 400, 900, 0.7)
y = blank(0.8); place(y, filt(noise(0.7), "lp", 600) * adsr(0.7, 0.05, 0.3, 0.7, 0.2) * 0.7, 0); [place(y, burst(0.04, 300, 2000, 0.002, 0.02) * 0.4, RNG.random() * 0.6) for _ in range(8)]; S["burrow"] = y
y = blank(0.9); [place(y, voice(560 - k * 25, 0.12, 0, (900, 2200), 0.8) * 0.6, k * 0.13) for k in range(5)]; S["laugh"] = verb(y, 0.3, 0.15)
# ---------------------------------------------------------------- fishing
y = blank(0.7); place(y, whoosh(0.35, 600, 2600, 0.6), 0); place(y, sweep(1800, 900, 0.3, "tri") * env(0.3, 0.005, 0.12) * 0.12, 0.05); place(y, drop(500, 1000, 0.06, 0.6), 0.5); place(y, splashy(0.15, 600, 3000, 2) * 0.4, 0.5); S["cast"] = y
y = blank(0.4); place(y, drop(700, 1500, 0.05, 0.7), 0); place(y, drop(500, 1200, 0.05, 0.6), 0.1); place(y, splashy(0.15, 700, 3000, 2) * 0.4, 0.05); place(y, bell(mtof(93), 0.3, 1.2) * 0.25, 0); S["bite"] = y
y = blank(0.3); [place(y, burst(0.012, 2500, 7000, 0.0003, 0.004) * 0.6, k * 0.03) for k in range(9)]; S["reel"] = y
y = blank(1.4); place(y, splashy(0.5, 300, 3500, 7), 0); place(y, strum([67, 71, 74, 79], 0.6, 0.02, 0.35), 0.25); place(y, arp([79, 83, 86, 91], 0.06, 0.4, "kalimba", 0.3), 0.45); S["catch"] = verb(y, 0.5, 0.2)
y = blank(0.7); place(y, burst(0.02, 1500, 9000, 0.0002, 0.006), 0); place(y, sweep(1400, 200, 0.4, "tri") * env(0.4, 0.003, 0.15) * 0.4, 0.01); place(y, arp([64, 60, 55], 0.1, 0.25, "synth", 0.3), 0.15); S["snap"] = y
# ---------------------------------------------------------------- flow, bosses
y = blank(1.1); place(y, whoosh(0.4, 400, 2200, 0.45), 0); place(y, strum([62, 66, 69, 74], 0.5, 0.018, 0.4), 0.28); place(y, brass(69, 0.45) * 0.25, 0.3); place(y, thud(120, 50, 0.3) * 0.5, 0.3); S["phase"] = verb(y, 0.6, 0.2)
S["phase_clear"] = verb(arp([67, 72, 76, 79, 84, 88], 0.07, 0.35, "steel", 0.45), 0.5, 0.25)
y = blank(2.6); place(y, arp([60, 64, 67, 72, 76, 79], 0.08, 0.35, "steel", 0.4), 0); place(y, strum([60, 64, 67, 72, 76], 1.2, 0.02, 0.4), 0.55); [place(y, brass(m, 1.2, 3200) * 0.22, 0.55) for m in (72, 76, 79)]; place(y, thud(110, 45, 0.5) * 0.6, 0.55); [place(y, bell(mtof(96 + k * 2), 0.5, 1.3) * 0.12, 0.6 + k * 0.08) for k in range(6)]; S["stage_clear"] = verb(y, 0.9, 0.3)
y = blank(2.0); place(y, sweep(200, 1600, 1.4, "tri") * adsr(1.4, 0.6, 0.4, 0.6, 0.4) * 0.14, 0); [place(y, bell(mtof(84 + k * 2), 0.8, 1.2) * 0.12, k * 0.1) for k in range(10)]; place(y, filt(noise(1.6), "hp", 4000) * adsr(1.6, 0.6, 0.4, 0.5, 0.5) * 0.08, 0); S["wave"] = verb(y, 1.0, 0.4)
S["fail"] = verb(arp([64, 60, 57, 52], 0.12, 0.35, "synth", 0.45), 0.5, 0.2)
y = blank(0.5); [place(y, sweep(1300, 1300, 0.12, "square", "lin") * env(0.12, 0.003, 0.09) * 0.35, i * 0.17) for i in range(2)]; S["warn"] = y
y = blank(2.4); place(y, brass(36, 2.0, 850) * 0.8, 0); place(y, brass(43, 2.0, 850) * 0.5, 0); place(y, sweep(50, 36, 2.2) * adsr(2.2, 0.2, 0.6, 0.8, 0.4) * 0.7, 0); place(y, thud(80, 26, 0.9), 0, 0.85); place(y, thud(80, 26, 0.9), 0.9, 0.7); place(y, voice(240, 1.0, 5, (500, 1100), 0.8) * 0.3, 1.2); S["boss"] = verb(y, 1.0, 0.3)
y = blank(0.45); place(y, metal(420, 0.35) * 0.45, 0); place(y, thud(180, 60, 0.2) * 0.8, 0); place(y, burst(0.05, 900, 5000, 0.001, 0.02) * 0.5, 0); S["boss_hit"] = y
y = blank(2.6); place(y, explosion(1.6, 50, 2600), 0); [place(y, metal(300 + RNG.random() * 500, 0.4) * 0.18, 0.2 + k * 0.15) for k in range(6)]; place(y, sweep(500, 80, 1.2, "saw") * env(1.2, 0.01, 0.5) * 0.15, 0.1); place(y, arp([72, 76, 79, 84, 88], 0.08, 0.5, "steel", 0.3), 1.3); S["boss_down"] = verb(y, 1.0, 0.3)
y = blank(1.3); place(y, thud(60, 20, 1.0) * 1.5, 0); place(y, filt(noise(1.1), "lp", 450) * env(1.1, 0.005, 0.4), 0, 1.0); place(y, burst(0.3, 150, 2000, 0.001, 0.08) * 0.6, 0); S["slam"] = verb(y, 0.9, 0.25)
y = blank(1.0); place(y, sweep(2400, 700, 0.8, "saw") * adsr(0.8, 0.02, 0.3, 0.7, 0.2) * 0.25, 0); place(y, filt(noise(0.8), "hp", 2500) * env(0.8, 0.01, 0.3) * 0.25, 0); S["laser"] = verb(y, 0.5, 0.2)
y = blank(1.4); place(y, thud(110, 35, 0.6) * 1.1, 0); [place(y, metal(250 + RNG.random() * 700, 0.3) * 0.2, RNG.random() * 0.5) for _ in range(8)]; [place(y, burst(0.06, 400, 5000, 0.001, 0.03) * 0.4, RNG.random() * 0.6) for _ in range(10)]; S["crash"] = verb(y, 0.7, 0.25)
y = blank(0.08); place(y, kalimba(mtof(96), 0.06) * 0.6, 0); S["tick"] = y

src = open(os.path.join(HERE, "..", "src", "wish", "sound.ts"), encoding="utf-8").read()
arr = src[src.index("export const WISH_SFX = ["): src.index("] as const;")]
names = re.findall(r'"([a-z0-9_]+)"', arr)
missing = [n for n in names if n not in S]
assert not missing, missing
for n in names: write(n, S[n])
print("done:", len(names), "sounds")
