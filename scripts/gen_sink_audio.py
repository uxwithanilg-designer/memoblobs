"""Sinkhole Havoc sound effects, synthesised from scratch (numpy + scipy; no samples, all original): gulps from a
pop to a building-sized rumble, crunches, glass, little cartoon screams, car horns, moos, barks and clucks, splashes,
buildings crumbling, coins, gems, power-ups, size-ups, every gun (spitter, twin, scatter, rail, rocket, tesla, mortar),
hits, bombs and blasts (quake, freeze, magnet, nova), swallowing a rival hole and being swallowed, the shield, turbo,
warnings, the titan's stomp, roar and laser, sirens, the train horn, sky drops whistling down and landing, phase and
stage fanfares and the menu sounds. The music is played live in the game (src/sink/music.ts).

usage: python scripts/gen_sink_audio.py [out-dir]          (default: public/audio/arcade)
  Files: sfx_sink_<name>.mp3 (mono). Needs ffmpeg on PATH or the imageio-ffmpeg package.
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
    """a rush of air: a band of noise that sweeps up then away"""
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
    tmp = os.path.join(tempfile.gettempdir(), f"sink_{name}.wav")
    with wave.open(tmp, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    dst = os.path.join(OUT, f"sfx_sink_{name}.mp3")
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
    for i, m in enumerate(ms): place(y, (synth(m, d) if kind == "synth" else bell(mtof(m), d, 1.2)) * g, i * step)
    return y




def gulp(f0, f1, d, g=1.0):
    """a wet gulp: a falling resonant pop with a little throat noise"""
    t = tt(d)
    f = f0 * (f1 / f0) ** (t / d)
    ph = 2 * np.pi * np.cumsum(f) / SR
    y = np.sin(ph + 1.8 * np.sin(ph * 0.5)) * env(d, 0.004, d * 0.35)
    y += filt(noise(d), "bp", (f0 * 0.5, f0 * 2.5)) * env(d, 0.002, d * 0.15) * 0.35
    return y * g


def voice(f0, d, vib=6, formant=(700, 1200), shape=1.0):
    """a small cartoon voice: a buzzy tone through two formant bands"""
    t = tt(d)
    f = f0 * (1 + 0.04 * np.sin(2 * np.pi * vib * t)) * (1 + shape * 0.25 * np.sin(np.pi * t / d))
    ph = 2 * np.pi * np.cumsum(f) / SR
    src = 2 * ((ph / (2 * np.pi)) % 1) - 1
    y = filt(src, "bp", (formant[0] * 0.7, formant[0] * 1.3)) + filt(src, "bp", (formant[1] * 0.8, formant[1] * 1.25)) * 0.6
    return y * adsr(d, 0.03, 0.15, 0.8, d * 0.3)


S = {}
# ---------------------------------------------------------------- swallowing
y = blank(0.3); place(y, gulp(700, 260, 0.2), 0); place(y, burst(0.03, 1500, 5000, 0.001, 0.01) * 0.3, 0); S["gulp"] = y
y = blank(0.45); place(y, gulp(420, 140, 0.32, 1.1), 0); place(y, thud(160, 70, 0.15) * 0.5, 0.02); S["gulp_mid"] = y
y = blank(0.8); place(y, gulp(260, 70, 0.55, 1.2), 0); place(y, thud(110, 40, 0.4) * 0.9, 0.04); place(y, filt(noise(0.6), "lp", 700) * env(0.6, 0.02, 0.2) * 0.5, 0.05); S["gulp_big"] = verb(y, 0.5, 0.18)
y = blank(1.6); place(y, gulp(180, 40, 1.0, 1.3), 0); place(y, thud(80, 25, 0.9) * 1.2, 0.05); place(y, filt(noise(1.4), "lp", 500) * adsr(1.4, 0.05, 0.4, 0.6, 0.5) * 0.8, 0.05); [place(y, burst(0.05, 600, 4000, 0.002, 0.02) * 0.4, 0.1 + RNG.random() * 0.8) for _ in range(8)]; S["gulp_huge"] = verb(y, 0.9, 0.25)
y = blank(0.45); [place(y, burst(0.03, 600, 5000, 0.0005, 0.012) * (0.6 + RNG.random() * 0.4), i * 0.04 + RNG.random() * 0.01) for i in range(6)]; place(y, metal(700, 0.25) * 0.3, 0); place(y, thud(140, 50, 0.2) * 0.6, 0); S["crunch"] = y
y = blank(0.7); [place(y, bell(2400 + RNG.random() * 3000, 0.25, 1.6) * 0.18, RNG.random() * 0.25) for _ in range(9)]; place(y, burst(0.08, 3000, 11000, 0.0005, 0.03) * 0.6, 0); S["glass"] = y
y = blank(0.7); place(y, voice(620, 0.6, 9, (900, 2400), 1.5) * 0.7, 0); S["scream"] = verb(y, 0.4, 0.15)
t = tt(0.45); y = (sweep(420, 420, 0.45, "square", "lin") * 0.5 + sweep(530, 530, 0.45, "square", "lin") * 0.4); y = filt(y, "bp", (300, 2500)) * adsr(0.45, 0.01, 0.1, 0.8, 0.05); S["honk"] = y
y = voice(130, 0.9, 3, (500, 900), -0.6) * 0.9; S["moo"] = verb(y, 0.4, 0.15)
y = blank(0.4); place(y, voice(420, 0.12, 0, (800, 1800), 0.4), 0); place(y, voice(380, 0.14, 0, (800, 1700), 0.4), 0.18); S["bark"] = y
y = blank(0.5); [place(y, voice(900 + i * 60, 0.07, 0, (1200, 2600), 0.3) * 0.7, i * 0.09) for i in range(4)]; S["cluck"] = y
y = blank(0.9); place(y, filt(noise(0.8), "bp", (300, 3000)) * env(0.8, 0.005, 0.25), 0); [place(y, gulp(1200 + RNG.random() * 800, 600, 0.08, 0.3), 0.05 + RNG.random() * 0.4) for _ in range(6)]; S["splash"] = y
y = blank(2.2); [place(y, burst(0.08, 200, 3500, 0.002, 0.04) * (0.4 + RNG.random() * 0.5), RNG.random() * 1.4) for _ in range(18)]; place(y, thud(70, 25, 1.4) * 1.1, 0); place(y, filt(noise(2.0), "lp", 450) * adsr(2.0, 0.05, 0.6, 0.6, 0.8) * 0.9, 0); S["crumble"] = verb(y, 1.0, 0.25)
y = filt(noise(1.4), "lp", 260) * adsr(1.4, 0.1, 0.5, 0.7, 0.6); place(y, thud(60, 25, 1.0) * 0.6, 0); S["rumble"] = y
# ---------------------------------------------------------------- pickups and growth
y = blank(0.3); place(y, bell(mtof(93), 0.22, 1.3) * 0.45, 0); place(y, bell(mtof(100), 0.22, 1.3) * 0.35, 0.05); S["coin"] = y
y = blank(0.5); place(y, bell(mtof(96), 0.35, 1.5) * 0.4, 0); place(y, bell(mtof(103), 0.35, 1.5) * 0.3, 0.06); place(y, sweep(2000, 4000, 0.2, "tri") * env(0.2, 0.01, 0.08) * 0.08, 0); S["gem"] = y
y = arp([62, 66, 69, 74, 78, 81, 86], 0.04, 0.14); place(y, whoosh(0.3, 600, 3200, 0.35), 0); S["power"] = y
S["heart"] = verb(arp([72, 76, 79, 84, 88, 91], 0.07, 0.45, "bell", 0.45), 0.5, 0.25)
y = blank(0.7); place(y, sweep(300, 900, 0.35, "tri") * env(0.35, 0.01, 0.15) * 0.4, 0); place(y, arp([72, 79, 84], 0.05, 0.25, "bell", 0.35), 0.12); S["sizeup"] = verb(y, 0.5, 0.25)
y = blank(1.4); place(y, sweep(150, 1200, 0.7, "saw") * adsr(0.7, 0.5, 0.1, 0.9, 0.1) * 0.18, 0); place(y, arp([67, 72, 76, 79, 84, 88], 0.06, 0.5, "bell", 0.4), 0.45); place(y, thud(110, 45, 0.4) * 0.7, 0.45); S["sizeup_big"] = verb(y, 0.8, 0.3)
S["combo"] = arp([79, 84, 88, 91, 96], 0.035, 0.18, "synth", 0.4)
y = blank(1.0); [place(y, bell(mtof(88 + (i % 4) * 3), 0.25, 1.3) * 0.3, i * 0.06) for i in range(10)]; S["frenzy"] = verb(y, 0.5, 0.25)
# ---------------------------------------------------------------- guns
y = blank(0.3); place(y, gulp(500, 900, 0.08, 0.5), 0); place(y, burst(0.04, 900, 5000, 0.0005, 0.012) * 0.7, 0); place(y, thud(220, 110, 0.08) * 0.6, 0); S["shot"] = y
y = blank(0.35); place(y, S["shot"] * 0.8, 0); place(y, S["shot"] * 0.7, 0.07); S["twin"] = y
y = blank(0.4); [place(y, burst(0.05, 600, 6000, 0.0005, 0.02) * 0.6, i * 0.012) for i in range(5)]; place(y, thud(160, 50, 0.2) * 0.9, 0); S["scatter"] = verb(y, 0.3, 0.12)
y = blank(0.5); place(y, sweep(3000, 600, 0.2, "saw") * env(0.2, 0.001, 0.08) * 0.35, 0); place(y, burst(0.03, 4000, 12000, 0.0003, 0.01) * 0.6, 0); place(y, filt(noise(0.4), "hp", 3000) * env(0.4, 0.005, 0.15) * 0.25, 0.02); S["rail"] = y
y = blank(0.9); place(y, burst(0.08, 400, 3000, 0.001, 0.04) * 0.8, 0); place(y, filt(noise(0.8), "bp", (500, 2500)) * adsr(0.8, 0.05, 0.3, 0.6, 0.3) * 0.5, 0.03); S["rocket"] = y
y = blank(0.5); [place(y, burst(0.02, 2500, 12000, 0.0003, 0.006) * (0.5 + RNG.random() * 0.5), RNG.random() * 0.35) for _ in range(14)]; place(y, sweep(800, 1800, 0.3, "square") * env(0.3, 0.005, 0.1) * 0.12, 0); S["tesla"] = y
y = blank(0.7); place(y, thud(160, 70, 0.25), 0, 1.0); place(y, sweep(300, 900, 0.5, "tri") * env(0.5, 0.01, 0.2) * 0.25, 0.05); S["mortar"] = y
y = blank(0.35); place(y, thud(200, 70, 0.15), 0, 0.9); place(y, burst(0.05, 800, 4000, 0.001, 0.02), 0, 0.6); place(y, zap(700, 200, 0.2, "square") * 0.18, 0.02); S["hit"] = y
y = blank(0.3); place(y, burst(0.04, 1200, 6000, 0.0005, 0.015), 0, 0.6); place(y, thud(180, 90, 0.1) * 0.5, 0); place(y, metal(1500, 0.1) * 0.1, 0); S["hit_bld"] = y
# ---------------------------------------------------------------- bombs
S["throw"] = whoosh(0.3, 400, 1500, 0.8)
S["boom"] = explosion(1.0, 65, 2800)
S["boom_big"] = explosion(2.0, 45, 2100)
y = blank(1.3); place(y, sweep(2600, 600, 0.5, "tri") * env(0.5, 0.005, 0.2) * 0.3, 0); [place(y, bell(mtof(96 + k * 2), 0.6, 1.4) * 0.18, 0.05 + k * 0.05) for k in range(5)]; place(y, filt(noise(0.9), "hp", 3000) * env(0.9, 0.01, 0.35) * 0.4, 0); S["freeze"] = verb(y, 0.8, 0.35)
t = tt(1.2); y = sweep(80, 400, 1.2, "saw") * adsr(1.2, 0.6, 0.2, 0.7, 0.3) * 0.25 * (0.7 + 0.3 * np.sin(2 * np.pi * 9 * t)); place(y, filt(noise(1.2), "bp", (200, 1200)) * adsr(1.2, 0.5, 0.3, 0.6, 0.3) * 0.4, 0); S["magnet"] = verb(y, 0.6, 0.25)
y = blank(2.4); place(y, sweep(200, 1400, 0.4, "saw") * adsr(0.4, 0.35, 0.05, 0.9, 0.02) * 0.2, 0); place(y, explosion(2.0, 40, 3000), 0.35); S["nova"] = y
# ---------------------------------------------------------------- holes
y = blank(1.6); place(y, gulp(220, 50, 1.1, 1.3), 0); place(y, sweep(900, 120, 1.0, "tri") * env(1.0, 0.01, 0.4) * 0.3, 0); place(y, arp([72, 76, 79, 84], 0.07, 0.3, "bell", 0.3), 0.6); S["eat_rival"] = verb(y, 0.8, 0.28)
y = blank(1.5); place(y, sweep(600, 80, 1.0, "tri") * env(1.0, 0.01, 0.5) * 0.5, 0); place(y, gulp(300, 60, 0.6, 0.8), 0.3); place(y, arp([67, 63, 60, 55], 0.12, 0.3, "synth", 0.3), 0.5); S["eaten"] = verb(y, 0.6, 0.25)
y = blank(0.9); place(y, sweep(200, 1400, 0.5, "tri") * env(0.5, 0.02, 0.25) * 0.3, 0); place(y, arp([72, 79, 84], 0.06, 0.3, "bell", 0.3), 0.3); S["respawn"] = verb(y, 0.6, 0.3)
y = blank(1.1); place(y, arp([76, 83, 88, 95], 0.05, 0.5, "bell", 0.3), 0); place(y, sweep(400, 1000, 0.8) * adsr(0.8, 0.2, 0.3, 0.7, 0.3) * 0.2, 0); S["shield"] = verb(y, 0.7, 0.3)
y = blank(0.9); place(y, sweep(200, 1600, 0.6, "saw") * env(0.6, 0.01, 0.3) * 0.25, 0); place(y, whoosh(0.6, 500, 3000, 0.6), 0.05); S["turbo"] = y
y = blank(0.5); [place(y, sweep(1300, 1300, 0.12, "square", "lin") * env(0.12, 0.003, 0.09) * 0.35, i * 0.17) for i in range(2)]; S["warn"] = y
# ---------------------------------------------------------------- titans and the city
y = blank(1.4); place(y, thud(55, 18, 1.0) * 1.5, 0); place(y, filt(noise(1.2), "lp", 450) * env(1.2, 0.005, 0.45), 0, 1.0); place(y, burst(0.3, 150, 2000, 0.001, 0.08) * 0.6, 0); S["stomp"] = verb(y, 0.9, 0.25)
t = tt(1.8); f = 95 * (1 + 0.14 * np.sin(2 * np.pi * 7 * t)) * np.linspace(1.3, 0.62, n_(1.8)); ph = 2 * np.pi * np.cumsum(f) / SR
y = np.tanh((2 * ((ph / (2 * np.pi)) % 1) - 1) * 3.4) * 0.6 + filt(noise(1.8), "bp", (150, 1300)) * 0.45; y = filt(y, "bp", (80, 2600)) * adsr(1.8, 0.12, 0.4, 0.85, 0.5)
place(y, metal(240, 1.2) * 0.12, 0.1); S["roar"] = verb(y, 0.9, 0.3)
y = blank(1.0); place(y, sweep(2400, 700, 0.8, "saw") * adsr(0.8, 0.02, 0.3, 0.7, 0.2) * 0.25, 0); place(y, filt(noise(0.8), "hp", 2500) * env(0.8, 0.01, 0.3) * 0.25, 0); S["laser"] = verb(y, 0.5, 0.2)
t = tt(1.6); f = 700 + 300 * np.sin(2 * np.pi * 1.6 * t); ph = 2 * np.pi * np.cumsum(f) / SR; y = filt(2 * ((ph / (2 * np.pi)) % 1) - 1, "lp", 2500) * adsr(1.6, 0.1, 0.3, 0.8, 0.3) * 0.4; S["siren"] = y
y = blank(1.6); [place(y, filt(sweep(m, m, 1.2, "saw", "lin"), "lp", 1400) * adsr(1.2, 0.05, 0.3, 0.8, 0.3) * 0.3, 0) for m in (311, 392, 466)]; S["train"] = verb(y, 0.7, 0.25)
y = blank(1.6); t = tt(1.4); place(y, sweep(2600, 500, 1.4, "sine") * adsr(1.4, 0.2, 0.3, 0.7, 0.2) * 0.3, 0); place(y, filt(noise(1.4), "bp", (800, 3500)) * adsr(1.4, 0.4, 0.3, 0.5, 0.2) * 0.15, 0); S["drop"] = y
y = blank(0.8); place(y, thud(120, 40, 0.45) * 1.2, 0); place(y, burst(0.2, 200, 3000, 0.001, 0.06) * 0.6, 0); S["land"] = verb(y, 0.5, 0.2)
# ---------------------------------------------------------------- flow and menus
y = blank(1.0); place(y, whoosh(0.4, 400, 2200, 0.5), 0); place(y, brass(62, 0.5) * 0.5, 0.3); place(y, brass(69, 0.5) * 0.4, 0.3); place(y, thud(120, 50, 0.3) * 0.6, 0.3); S["phase"] = verb(y, 0.6, 0.2)
S["phase_clear"] = verb(arp([67, 72, 76, 79, 84, 88], 0.07, 0.32, "synth", 0.45), 0.5, 0.2)
y = blank(2.4); place(y, arp([60, 64, 67, 72, 76, 79], 0.08, 0.3), 0); [place(y, brass(m, 1.2, 3200) * 0.38, 0.55) for m in (72, 76, 79, 84)]; place(y, thud(110, 45, 0.5) * 0.7, 0.55); [place(y, bell(mtof(96 + k * 2), 0.5, 1.3) * 0.12, 0.6 + k * 0.08) for k in range(6)]; S["stage_clear"] = verb(y, 0.9, 0.3)
S["fail"] = verb(arp([64, 60, 57, 52], 0.12, 0.35, "synth", 0.45), 0.5, 0.2)
y = blank(1.1); place(y, sweep(150, 1100, 0.45, "saw") * adsr(0.45, 0.35, 0.1, 0.9, 0.05) * 0.2, 0); place(y, brass(64, 0.5) * 0.5, 0.42); place(y, brass(71, 0.5) * 0.4, 0.42); place(y, gulp(300, 100, 0.3, 0.6), 0.42); S["start"] = verb(y, 0.5, 0.2)
y = blank(2.4); place(y, brass(36, 2.0, 850) * 0.8, 0); place(y, brass(43, 2.0, 850) * 0.5, 0); place(y, sweep(50, 36, 2.2) * adsr(2.2, 0.2, 0.6, 0.8, 0.4) * 0.7, 0); place(y, thud(80, 26, 0.9), 0, 0.85); place(y, thud(80, 26, 0.9), 0.9, 0.7); S["boss"] = verb(y, 1.0, 0.3)
y = blank(0.06); place(y, burst(0.02, 2000, 7000, 0.0005, 0.005), 0, 0.5); place(y, gulp(1400, 900, 0.04, 0.2), 0); S["tap"] = y
S["open"] = whoosh(0.3, 450, 2600, 0.7)
y = blank(0.55); place(y, bell(mtof(91), 0.4) * 0.4, 0); place(y, bell(mtof(96), 0.4) * 0.4, 0.07); place(y, gulp(800, 400, 0.1, 0.3), 0); S["buy"] = y
S["upgrade"] = verb(arp([67, 72, 76, 79, 84, 88], 0.05, 0.22), 0.4, 0.2)
y = blank(0.4); place(y, gulp(600, 300, 0.15, 0.6), 0.02); place(y, whoosh(0.2, 800, 2600, 0.4), 0); S["equip"] = y
S["whoosh"] = whoosh(0.32, 280, 1900, 0.8)

src = open(os.path.join(HERE, "..", "src", "sink", "sound.ts"), encoding="utf-8").read()
arr = src[src.index("export const SINK_SFX = ["): src.index("] as const;")]
import re
names = re.findall(r'"([a-z_]+)"', arr)
missing = [n for n in names if n not in S]
assert not missing, missing
for n in names: write(n, S[n])
print("done:", len(names), "sounds")
