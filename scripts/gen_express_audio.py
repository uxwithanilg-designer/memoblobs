"""Runaway Toy Express sound effects, synthesised from scratch (numpy + scipy; no samples, all original): Rivet's
boots on wood and iron, jumps, landings, knee slides and lane swishes, toy-coin chimes, hearts, power-ups (a magnet
hum, the shield bubble and its pop, rocket boots, turbo, double coins), golden tickets, bumps and tumbles, the steam
whistle, the bell, the clatter of the wheels, the brakes and their steam, the zip line, a toy cow's squeaky moo,
smashed crates, rolling barrels, a dynamite fuse and the boom, falling rocks and thunder, the lasso and its catch, the
outlaws' wind-up laugh and their tumble, banners, the leg and stage fanfares, warnings, a crane's creak, a cheer, and
the menu sounds. The music is played live in the game (src/express/music.ts), so there are no music files.

usage: python scripts/gen_express_audio.py [out-dir]          (default: public/audio/arcade)
  Files: sfx_express_<name>.mp3 (mono). Needs ffmpeg on PATH or the imageio-ffmpeg package.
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


def fm(f, d, ratio=2.0, index=2.0, dec=0.3):
    t = tt(d)
    mod = np.sin(2 * np.pi * f * ratio * t) * index * np.exp(-t / (dec * 0.6))
    return np.sin(2 * np.pi * f * t + mod) * np.exp(-t / dec)


def bell(f, d, bright=1.0):
    t = tt(d)
    parts = [(1, 1, d * 0.6), (2.76, 0.5 * bright, d * 0.25), (5.4, 0.3 * bright, d * 0.12), (8.9, 0.15 * bright, d * 0.06)]
    return sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / dec) for r, a, dec in parts)


def metal(f, d):
    """an inharmonic metal clang"""
    t = tt(d)
    return sum(a * np.sin(2 * np.pi * f * r * t + RNG.random() * 6) * np.exp(-t / (d * k)) for r, a, k in ((1, 1, 0.5), (1.47, 0.7, 0.35), (2.09, 0.5, 0.25), (2.83, 0.4, 0.18), (3.71, 0.3, 0.12)))


def pluck(m, d=0.35): return fm(mtof(m), d, 3.0, 1.2, d * 0.45) * np.minimum(1, tt(d) / 0.002)


def brass(m, d, bright=2800):
    f = mtof(m)
    y = sweep(f * 0.985, f, d, "saw", "lin") * 0.55 + sweep(f * 1.006, f * 1.006, d, "saw", "lin") * 0.45
    return filt(y, "lp", bright) * adsr(d, 0.025, 0.2, 0.72, 0.12)


def synth(m, d, cut=3200):
    f = mtof(m)
    y = sweep(f, f, d, "square", "lin") * 0.4 + sweep(f * 1.01, f * 1.01, d, "saw", "lin") * 0.6
    return filt(y, "lp", cut) * adsr(d, 0.01, 0.15, 0.6, 0.08)


def thud(f0=110, f1=40, d=0.3): return sweep(f0, f1, d) * env(d, 0.002, d * 0.35)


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
    tmp = os.path.join(tempfile.gettempdir(), f"express_{name}.wav")
    with wave.open(tmp, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    dst = os.path.join(OUT, f"sfx_express_{name}.mp3")
    subprocess.run([ffmpeg(), "-y", "-hide_banner", "-loglevel", "error", "-i", tmp, "-codec:a", "libmp3lame", "-b:a", "96k", "-ac", "1", dst], check=True)
    os.remove(tmp)
    print("sfx", name, round(len(y) / SR, 2), "s", flush=True)



S = {}


def tap_(f, d=0.06, g=0.6): return filt(noise(d), "bp", (f * 0.6, f * 1.8)) * env(d, 0.001, d * 0.25) * g


# ---------------------------------------------------------------- Rivet
y = blank(0.16); place(y, tap_(1400, 0.05, 0.7), 0); place(y, thud(180, 90, 0.06) * 0.5, 0)
S["step"] = filt(y, "lp", 6000)
y = blank(0.18); place(y, metal(900, 0.12) * 0.25, 0); place(y, tap_(2400, 0.04, 0.5), 0); place(y, thud(200, 110, 0.05) * 0.4, 0)
S["step_iron"] = y
y = blank(0.35); place(y, sweep(280, 720, 0.18, "tri") * env(0.18, 0.004, 0.09) * 0.5, 0); place(y, filt(noise(0.15), "bp", (900, 3500)) * env(0.15, 0.01, 0.05) * 0.4, 0); place(y, pluck(79, 0.18) * 0.25, 0.02)
S["jump"] = y
y = blank(0.3); place(y, thud(150, 60, 0.18), 0, 0.9); place(y, tap_(900, 0.08, 0.6), 0)
S["land"] = y
d = 0.55; t = tt(d)
S["slide"] = filt(noise(d), "bp", (500, 2600)) * adsr(d, 0.02, 0.2, 0.6, 0.2) * (0.8 + 0.2 * np.sin(2 * np.pi * 30 * t)) * 0.7
d = 0.22; t = tt(d)
S["swish"] = filt(noise(d), "bp", (700, 4200)) * np.sin(np.pi * t / d) ** 2 * 0.7
# ---------------------------------------------------------------- pickups
y = blank(0.4); place(y, bell(2093, 0.3, 1.1) * 0.5, 0); place(y, bell(3136, 0.28, 1.1) * 0.35, 0.045)
S["coin"] = y
y = blank(0.8)
for i, m in enumerate((72, 76, 79, 84)): place(y, bell(mtof(m), 0.45, 1.1) * 0.4, i * 0.06)
place(y, sweep(400, 900, 0.3) * env(0.3, 0.01, 0.15) * 0.2, 0)
S["heart"] = verb(y, 0.5, 0.2)
y = blank(0.9)
for i, m in enumerate((67, 71, 74, 79, 83, 86)): place(y, synth(m, 0.13) * 0.45, i * 0.055)
S["power"] = verb(y, 0.6, 0.22)
d = 0.9; t = tt(d)
S["magnet"] = (sweep(120, 180, d, "saw") * 0.3 + np.sin(2 * np.pi * 60 * t) * 0.2) * (0.6 + 0.4 * np.sin(2 * np.pi * 14 * t)) * adsr(d, 0.05, 0.3, 0.7, 0.3)
y = blank(0.8); place(y, sweep(300, 1400, 0.5) * env(0.5, 0.03, 0.3) * 0.5, 0); place(y, bell(1568, 0.6, 1.4) * 0.3, 0.12)
S["shield"] = verb(y, 0.6, 0.25)
y = blank(0.5); place(y, filt(noise(0.2), "hp", 2500) * env(0.2, 0.001, 0.05), 0); place(y, sweep(1600, 300, 0.25) * env(0.25, 0.001, 0.1) * 0.4, 0)
S["shield_pop"] = y
d = 1.0; t = tt(d)
S["boots"] = filt(noise(d), "bp", (300, 2600)) * adsr(d, 0.08, 0.3, 0.8, 0.3) * 0.8 + sweep(200, 600, d, "saw") * env(d, 0.05, 0.5) * 0.15
y = blank(0.8); place(y, sweep(200, 1800, 0.35, "saw") * env(0.35, 0.01, 0.2) * 0.35, 0); place(y, filt(noise(0.6), "bp", (1000, 5000)) * env(0.6, 0.01, 0.25) * 0.5, 0.05)
S["turbo"] = filt(y, "lp", 7000)
y = blank(0.7); place(y, bell(1760, 0.4) * 0.4, 0); place(y, bell(1760, 0.4) * 0.4, 0.1); place(y, bell(2637, 0.45) * 0.4, 0.2)
S["double"] = y
y = blank(1.2)
for i, m in enumerate((76, 79, 83, 88, 91)): place(y, bell(mtof(m), 0.6, 1.3) * 0.38, i * 0.07)
place(y, filt(noise(0.8), "hp", 6000) * env(0.8, 0.05, 0.3) * 0.15, 0.1)
S["ticket"] = verb(y, 0.8, 0.3)
# ---------------------------------------------------------------- bumps
y = blank(0.6); place(y, thud(220, 70, 0.25), 0, 1.0); place(y, filt(noise(0.2), "bp", (300, 2000)) * env(0.2, 0.002, 0.06) * 0.7, 0); place(y, sweep(700, 300, 0.25, "tri") * env(0.25, 0.005, 0.12) * 0.3, 0.05)
S["hit"] = y
y = blank(1.1); place(y, sweep(900, 140, 0.9, "tri") * env(0.9, 0.01, 0.6) * 0.4, 0); place(y, filt(noise(1.0), "bp", (300, 1800)) * env(1.0, 0.05, 0.4) * 0.3, 0)
S["fall"] = y
y = blank(0.6)
for i, m in enumerate((72, 67, 64)): place(y, synth(m, 0.16, 2200) * 0.45, i * 0.11)
S["life"] = y
y = blank(1.2)
for i, m in enumerate((67, 64, 60, 55)): place(y, brass(m, 0.28, 1800) * 0.5, i * 0.2)
S["fail"] = verb(y, 0.7, 0.2)
# ---------------------------------------------------------------- the train
d = 1.6; t = tt(d)
wh = sum(np.sin(2 * np.pi * f * t + 0.3 * np.sin(2 * np.pi * 5.5 * t)) * a for f, a in ((523, 0.5), (659, 0.4), (784, 0.35), (1046, 0.15)))
S["whistle"] = verb(wh * adsr(d, 0.08, 0.4, 0.8, 0.3) * 0.5 + filt(noise(d), "bp", (1500, 4000)) * adsr(d, 0.05, 0.3, 0.5, 0.3) * 0.25, 1.1, 0.3)
y = blank(1.2)
for i in range(3): place(y, bell(880, 0.5, 1.4) * 0.5, i * 0.3)
S["bell"] = verb(y, 0.7, 0.25)
y = blank(0.9)
for i, at in enumerate((0, 0.12, 0.42, 0.54)): place(y, metal(380 + i * 30, 0.14) * 0.35, at); place(y, thud(140, 90, 0.08) * 0.4, at)
S["clatter"] = y
d = 2.0; t = tt(d)
S["brake"] = (filt(noise(d), "bp", (2500, 6500)) * 0.5 + np.sin(2 * np.pi * (2600 + 300 * np.sin(2 * np.pi * 3 * t)) * t) * 0.18) * adsr(d, 0.05, 0.5, 0.75, 0.5)
d = 1.2; t = tt(d)
S["steam"] = filt(noise(d), "bp", (800, 7000)) * adsr(d, 0.02, 0.3, 0.6, 0.6) * 0.7
d = 2.2; t = tt(d)
S["zip"] = filt(noise(d), "bp", (1200, 5000)) * np.minimum(1, t / 0.2) * np.exp(-np.maximum(0, t - 1.6) / 0.2) * (0.6 + 0.4 * np.sin(2 * np.pi * (4 + t * 6) * t)) * 0.6 + sweep(500, 900, d, "tri") * env(d, 0.1, 1.2) * 0.12
y = blank(0.9); place(y, sweep(420, 300, 0.55, "saw") * adsr(0.55, 0.04, 0.2, 0.6, 0.2) * 0.4, 0); place(y, sweep(900, 600, 0.3, "square") * env(0.3, 0.01, 0.1) * 0.1, 0.05)
S["cow"] = filt(y, "bp", (300, 2400))
y = blank(0.8); place(y, filt(noise(0.5), "bp", (400, 3000)) * env(0.5, 0.002, 0.12), 0)
for i in range(6): place(y, tap_(900 + RNG.random() * 1200, 0.05, 0.5), 0.05 + RNG.random() * 0.4)
place(y, thud(180, 70, 0.2) * 0.6, 0)
S["smash"] = y
d = 1.0; t = tt(d)
S["barrel"] = filt(noise(d), "lp", 500) * (0.6 + 0.4 * np.sin(2 * np.pi * 9 * t)) * adsr(d, 0.05, 0.3, 0.7, 0.3) * 1.5
d = 1.0; t = tt(d)
S["fuse"] = filt(noise(d), "bp", (2000, 8000)) * (0.6 + 0.4 * (RNG.random(n_(d)) > 0.9)) * adsr(d, 0.02, 0.3, 0.8, 0.05) * 0.6
y = blank(1.6); place(y, thud(90, 30, 0.7), 0, 1.0); place(y, filt(noise(1.4), "lp", 1800) * np.exp(-tt(1.4) / 0.3), 0, 1.0)
S["boom"] = verb(y, 1.0, 0.25)
y = blank(1.0); place(y, thud(110, 40, 0.4), 0, 1.0); place(y, filt(noise(0.8), "lp", 1200) * env(0.8, 0.005, 0.2) * 0.8, 0)
S["rock"] = y
y = blank(2.6); place(y, filt(noise(0.15), "hp", 2000) * env(0.15, 0.001, 0.04), 0); place(y, filt(noise(2.5), "lp", 300) * np.exp(-tt(2.5) / 0.7) * 1.5, 0.05)
S["thunder"] = verb(y, 1.3, 0.3)
# ---------------------------------------------------------------- the showdown
d = 0.6; t = tt(d)
S["lasso"] = filt(noise(d), "bp", (500, 2500)) * (0.5 + 0.5 * np.sin(2 * np.pi * (6 + t * 10) * t)) * np.sin(np.pi * t / d) * 0.8
y = blank(0.7); place(y, thud(260, 120, 0.12), 0, 0.8); place(y, metal(700, 0.3) * 0.4, 0.02); place(y, pluck(84, 0.3) * 0.4, 0.05)
S["lasso_hit"] = y
y = blank(1.4)
for i in range(6): place(y, sweep(380 - i * 20, 300 - i * 20, 0.14, "square") * env(0.14, 0.004, 0.06) * 0.3, i * 0.16)
for i in range(10): place(y, tap_(3000, 0.02, 0.25), i * 0.09)
S["laugh"] = filt(y, "lp", 3000)
y = blank(1.8); place(y, sweep(800, 150, 1.0, "square") * env(1.0, 0.01, 0.5) * 0.2, 0)
for i in range(8): place(y, metal(600 + RNG.random() * 900, 0.2) * 0.25, 0.3 + i * 0.12)
place(y, thud(160, 50, 0.4), 1.2, 0.8)
S["outlaw_down"] = y
# ---------------------------------------------------------------- fanfares and menus
d = 0.5; t = tt(d)
S["banner"] = filt(noise(d), "bp", (600, 5000)) * np.sin(np.pi * t / d) ** 2 * 0.5
y = blank(1.6)
for i, m in enumerate((67, 72, 76, 79)): place(y, brass(m, 0.22, 2600) * 0.45, i * 0.12)
place(y, brass(84, 0.7, 3000) * 0.5, 0.5); place(y, bell(2093, 0.8) * 0.2, 0.5)
S["leg_clear"] = verb(y, 0.8, 0.22)
y = blank(3.0)
for i, m in enumerate((60, 64, 67, 72, 67, 72, 76)): place(y, brass(m, 0.24, 2800) * 0.45, i * 0.14)
for m in (72, 76, 79, 84): place(y, brass(m, 1.4, 3200) * 0.3, 1.0)
for i in range(12): place(y, bell(mtof(84 + (i % 5) * 3), 0.5) * 0.12, 1.0 + i * 0.08)
S["stage_clear"] = verb(y, 1.2, 0.3)
y = blank(1.4)
for i, m in enumerate((72, 76, 79)): place(y, pluck(m, 0.3) * 0.5, i * 0.09)
place(y, wh[: n_(0.9)] * env(0.9, 0.05, 0.4) * 0.3, 0.3)
S["start"] = verb(y, 0.7, 0.2)
y = blank(0.45); place(y, bell(1318, 0.3, 1.2) * 0.5, 0); place(y, bell(1318, 0.3, 1.2) * 0.5, 0.16)
S["warn"] = y
d = 1.2; t = tt(d)
S["crane"] = filt(sweep(160, 220, d, "saw") * (0.5 + 0.5 * np.sin(2 * np.pi * 7 * t)), "bp", (300, 1800)) * adsr(d, 0.1, 0.3, 0.6, 0.3) * 0.5
y = blank(1.4)
for i in range(14): place(y, sweep(500 + RNG.random() * 400, 900 + RNG.random() * 600, 0.25, "tri") * env(0.25, 0.02, 0.1) * 0.15, RNG.random() * 0.5)
place(y, filt(noise(1.2), "bp", (800, 3500)) * adsr(1.2, 0.05, 0.4, 0.5, 0.5) * 0.3, 0)
S["cheer"] = verb(y, 0.8, 0.3)
y = blank(0.12); place(y, pluck(84, 0.1) * 0.6, 0)
S["tap"] = y
y = blank(0.5); place(y, sweep(400, 900, 0.18, "tri") * env(0.18, 0.005, 0.08) * 0.4, 0); place(y, pluck(79, 0.25) * 0.3, 0.05)
S["open"] = y
y = blank(0.8); place(y, bell(1568, 0.4) * 0.4, 0); place(y, bell(2093, 0.5) * 0.4, 0.08); place(y, tap_(3000, 0.05, 0.4), 0)
S["buy"] = y
y = blank(0.9)
for i, m in enumerate((72, 76, 79, 84)): place(y, pluck(m, 0.4) * 0.5, i * 0.06)
S["upgrade"] = verb(y, 0.6, 0.2)
y = blank(0.5); place(y, metal(1500, 0.08) * 0.4, 0); place(y, pluck(84, 0.3) * 0.4, 0.08)
S["equip"] = y

if __name__ == "__main__":
    for k, v in S.items(): write(k, v, peak=0.85 if k not in ("magnet", "boots", "brake", "steam", "zip", "barrel", "slide") else 0.7)
    print("done:", len(S), "sounds into", os.path.abspath(OUT))
