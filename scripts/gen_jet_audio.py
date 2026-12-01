"""Jetstorm Squadron sound effects, synthesised from scratch (numpy + scipy; no samples, all original): twin cannons,
the gatling, heavy shells, plasma bolts and the rail lance, missile launches (single, swarm, the heavy Hammer), lock
tones, bomb releases, explosions big and small, flak bursts, hits on armour, the missile alarm and the pull-up tone,
flares, the afterburner, coins, repairs, lives, power-ups and ammo, radio squelch, aircraft going down, ships sinking,
crashes, respawns, phase and operation fanfares, a failed phase, the start, the boss horn and the menu sounds. The
music is played live in the game (src/jet/music.ts), so there are no music files.

usage: python scripts/gen_jet_audio.py [out-dir]          (default: public/audio/arcade)
  Files: sfx_jet_<name>.mp3 (mono). Needs ffmpeg on PATH or the imageio-ffmpeg package.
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
RNG = np.random.default_rng(20261201)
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
    tmp = os.path.join(tempfile.gettempdir(), f"jet_{name}.wav")
    with wave.open(tmp, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    dst = os.path.join(OUT, f"sfx_jet_{name}.mp3")
    subprocess.run([ffmpeg(), "-y", "-hide_banner", "-loglevel", "error", "-i", tmp, "-codec:a", "libmp3lame", "-b:a", "96k", "-ac", "1", dst], check=True)
    os.remove(tmp)
    print("sfx", name, round(len(y) / SR, 2), "s", flush=True)



S = {}


def burst(d, lo, hi, a=0.001, dec=0.03): return filt(noise(d), "bp", (lo, hi)) * env(d, a, dec)


# ---------------------------------------------------------------- guns
y = blank(0.12); place(y, burst(0.08, 700, 4000, 0.001, 0.02), 0); place(y, thud(220, 90, 0.06) * 0.6, 0)
S["gun_twin"] = y
y = blank(0.07); place(y, burst(0.05, 1200, 5000, 0.001, 0.012) * 0.8, 0); place(y, thud(300, 140, 0.04) * 0.4, 0)
S["gun_gatling"] = y
y = blank(0.35); place(y, thud(160, 50, 0.25), 0, 1.0); place(y, burst(0.2, 300, 2500, 0.001, 0.06), 0); place(y, metal(500, 0.15) * 0.15, 0.01)
S["gun_heavy"] = y
y = blank(0.25); place(y, sweep(2400, 500, 0.16, "square") * env(0.16, 0.001, 0.07) * 0.4, 0); place(y, sweep(1200, 300, 0.2) * env(0.2, 0.001, 0.08) * 0.4, 0)
S["gun_plasma"] = filt(y, "lp", 7000)
y = blank(0.8); place(y, sweep(300, 3000, 0.25, "saw") * env(0.25, 0.2, 0.05) * 0.25, 0); place(y, burst(0.4, 1500, 8000, 0.001, 0.15), 0.24); place(y, sweep(3000, 200, 0.4) * env(0.4, 0.001, 0.15) * 0.5, 0.24)
S["gun_rail"] = verb(y, 0.5, 0.2)
# ---------------------------------------------------------------- missiles and bombs
d = 1.1; t = tt(d)
S["missile"] = filt(noise(d), "bp", (400, 4000)) * np.minimum(1, t / 0.03) * np.exp(-t / 0.45) + sweep(700, 220, d, "saw") * env(d, 0.005, 0.25) * 0.2
y = blank(1.3)
for i in range(4): place(y, S["missile"][: n_(0.8)] * 0.6, i * 0.09)
S["swarm"] = y
d = 1.4; t = tt(d)
S["hammer"] = place(filt(noise(d), "bp", (120, 2000)) * np.minimum(1, t / 0.05) * np.exp(-t / 0.6) * 1.2, thud(120, 40, 0.5), 0, 0.7)
y = blank(0.12); place(y, sweep(1800, 1800, 0.08, "square", "lin") * env(0.08, 0.002, 0.04) * 0.3, 0)
S["lock"] = y
y = blank(0.5)
for i in range(3): place(y, sweep(2400, 2400, 0.09, "square", "lin") * env(0.09, 0.002, 0.06) * 0.3, i * 0.12)
S["locked"] = y
y = blank(1.0); place(y, metal(400, 0.12) * 0.4, 0); place(y, sweep(1600, 500, 0.9) * adsr(0.9, 0.05, 0.3, 0.5, 0.2) * 0.25, 0.08)
S["bomb"] = y
y = blank(1.8); place(y, thud(90, 28, 0.8), 0, 1.0); place(y, filt(noise(1.6), "lp", 1800) * np.exp(-tt(1.6) / 0.35), 0, 1.0)
S["boom"] = verb(y, 1.0, 0.25)
y = blank(3.0); place(y, thud(70, 20, 1.4), 0, 1.0); place(y, filt(noise(2.8), "lp", 1200) * np.exp(-tt(2.8) / 0.7), 0, 1.0)
for i in range(6): place(y, filt(noise(0.3), "lp", 900) * env(0.3, 0.01, 0.12) * 0.6, 0.4 + RNG.random() * 1.6)
S["boom_big"] = verb(y, 1.4, 0.3)
y = blank(0.7); place(y, burst(0.4, 200, 2500, 0.001, 0.1), 0, 1.0); place(y, thud(180, 60, 0.2) * 0.5, 0)
S["flak"] = verb(y, 0.6, 0.2)
y = blank(0.3); place(y, metal(1400, 0.15) * 0.5, 0); place(y, burst(0.06, 2000, 7000), 0, 0.6)
S["hit"] = y
y = blank(0.6); place(y, thud(200, 60, 0.3), 0, 0.9); place(y, metal(600, 0.3) * 0.4, 0); place(y, burst(0.3, 400, 3000, 0.001, 0.1) * 0.6, 0)
S["hurt"] = y
# ---------------------------------------------------------------- warnings and pickups
y = blank(1.2)
for i in range(6): place(y, sweep(1500 if i % 2 == 0 else 1100, 1500 if i % 2 == 0 else 1100, 0.14, "square", "lin") * env(0.14, 0.003, 0.1) * 0.35, i * 0.18)
S["warn"] = filt(y, "lp", 5000)
y = blank(1.0)
for i in range(2): place(y, sweep(800, 800, 0.2, "square", "lin") * env(0.2, 0.005, 0.15) * 0.3, i * 0.45); place(y, sweep(600, 600, 0.2, "square", "lin") * env(0.2, 0.005, 0.15) * 0.3, i * 0.45 + 0.22)
S["pullup"] = filt(y, "lp", 4000)
y = blank(1.2)
for i in range(6): place(y, burst(0.08, 1000, 6000, 0.001, 0.03), i * 0.1)
place(y, filt(noise(1.0), "hp", 3000) * env(1.0, 0.05, 0.4) * 0.3, 0.05)
S["flare"] = y
d = 1.4; t = tt(d)
S["boost"] = filt(noise(d), "bp", (100, 1800)) * adsr(d, 0.15, 0.4, 0.8, 0.4) * 1.0 + sweep(60, 90, d, "saw") * adsr(d, 0.2, 0.3, 0.7, 0.4) * 0.2
y = blank(0.4); place(y, bell(1976, 0.25) * 0.5, 0); place(y, bell(2637, 0.3) * 0.45, 0.05)
S["coin"] = y
y = blank(0.9); place(y, metal(900, 0.1) * 0.3, 0); place(y, metal(1200, 0.1) * 0.3, 0.12)
for i, m in enumerate((72, 76, 79)): place(y, bell(mtof(m), 0.4) * 0.35, 0.25 + i * 0.07)
S["repair"] = y
y = blank(0.9)
for i, m in enumerate((72, 76, 79, 84)): place(y, bell(mtof(m), 0.45, 1.2) * 0.4, i * 0.07)
S["life"] = verb(y, 0.5, 0.2)
y = blank(0.9)
for i, m in enumerate((67, 71, 74, 79, 83, 86)): place(y, synth(m, 0.12) * 0.45, i * 0.05)
S["power"] = verb(y, 0.6, 0.22)
y = blank(0.4); place(y, metal(700, 0.12) * 0.4, 0); place(y, metal(950, 0.1) * 0.4, 0.09); place(y, thud(220, 140, 0.08), 0.16, 0.4)
S["ammo"] = y
y = blank(0.5); place(y, filt(noise(0.12), "bp", (1500, 4000)) * env(0.12, 0.002, 0.05) * 0.6, 0); place(y, sweep(1100, 1100, 0.06, "sine", "lin") * env(0.06, 0.002, 0.03) * 0.3, 0.1)
S["radio"] = y
# ---------------------------------------------------------------- down, sink, crash
y = blank(2.2); place(y, sweep(900, 120, 1.5, "saw") * env(1.5, 0.02, 0.8) * 0.15, 0); place(y, thud(100, 30, 0.6), 0.2, 0.9); place(y, filt(noise(1.6), "lp", 1500) * np.exp(-tt(1.6) / 0.4), 0.2, 0.9)
S["down"] = verb(y, 1.0, 0.25)
y = blank(3.2); place(y, thud(60, 20, 1.6), 0, 1.0); place(y, filt(noise(3.0), "lp", 700) * np.exp(-tt(3.0) / 0.9), 0, 1.0); place(y, filt(noise(1.5), "bp", (800, 5000)) * adsr(1.5, 0.2, 0.4, 0.6, 0.6) * 0.4, 0.9)
for i in range(4): place(y, metal(150 + RNG.random() * 120, 0.8) * 0.15, 0.5 + i * 0.5)
S["sink"] = verb(y, 1.4, 0.3)
y = blank(2.2); place(y, thud(80, 22, 0.9), 0, 1.0); place(y, filt(noise(2.0), "lp", 2200) * np.exp(-tt(2.0) / 0.5), 0, 1.0)
for i in range(6): place(y, metal(400 + RNG.random() * 800, 0.3) * 0.2, 0.1 + RNG.random() * 0.8)
S["crash"] = verb(y, 1.1, 0.3)
d = 1.2; t = tt(d)
S["respawn"] = filt(noise(d), "bp", (300, 3000)) * np.sin(np.pi * t / d) ** 2 * 0.7 + sweep(300, 900, d, "tri") * env(d, 0.1, 0.6) * 0.15
# ---------------------------------------------------------------- fanfares and menus
y = blank(1.0)
for i, m in enumerate((67, 72, 79)): place(y, brass(m, 0.25, 2600) * 0.45, i * 0.1)
S["phase"] = verb(y, 0.6, 0.2)
y = blank(1.8)
for i, m in enumerate((67, 72, 76, 79)): place(y, brass(m, 0.2, 2800) * 0.45, i * 0.11)
place(y, brass(84, 0.8, 3200) * 0.5, 0.48)
S["phase_clear"] = verb(y, 0.8, 0.22)
y = blank(3.4)
for i, m in enumerate((60, 64, 67, 72, 67, 72, 76)): place(y, brass(m, 0.24, 2800) * 0.45, i * 0.14)
for m in (72, 76, 79, 84): place(y, brass(m, 1.6, 3200) * 0.3, 1.0)
place(y, thud(90, 40, 0.6), 1.0, 0.6)
S["stage_clear"] = verb(y, 1.3, 0.3)
y = blank(1.4)
for i, m in enumerate((67, 63, 60, 55)): place(y, brass(m, 0.3, 1800) * 0.5, i * 0.22)
S["fail"] = verb(y, 0.8, 0.2)
d = 1.6; t = tt(d)
y = filt(noise(d), "bp", (100, 1500)) * adsr(d, 0.6, 0.4, 0.7, 0.4) * 0.6
place(y, brass(67, 0.5, 2600) * 0.4, 0.9); place(y, brass(74, 0.6, 2800) * 0.4, 1.05)
S["start"] = verb(y, 0.8, 0.2)
y = blank(2.6); place(y, brass(43, 1.2, 1200) * 0.6, 0); place(y, brass(46, 1.2, 1200) * 0.5, 1.0); place(y, thud(60, 30, 1.0), 0, 0.7)
S["boss"] = verb(y, 1.3, 0.3)
y = blank(0.12); place(y, sweep(1600, 1200, 0.06, "square", "lin") * env(0.06, 0.002, 0.03) * 0.3, 0)
S["tap"] = y
y = blank(0.5); place(y, sweep(500, 1100, 0.18, "tri") * env(0.18, 0.005, 0.08) * 0.4, 0); place(y, burst(0.1, 1500, 5000) * 0.3, 0.02)
S["open"] = y
y = blank(0.8); place(y, bell(1568, 0.4) * 0.4, 0); place(y, bell(2093, 0.5) * 0.4, 0.08); place(y, metal(900, 0.1) * 0.3, 0)
S["buy"] = y
y = blank(0.9)
for i, m in enumerate((72, 76, 79, 84)): place(y, synth(m, 0.12) * 0.45, i * 0.06)
S["upgrade"] = verb(y, 0.6, 0.2)
y = blank(0.5); place(y, metal(1500, 0.08) * 0.4, 0); place(y, metal(1100, 0.1) * 0.35, 0.08)
S["equip"] = y

if __name__ == "__main__":
    for k, v in S.items(): write(k, v, peak=0.85 if k not in ("boost", "respawn", "missile", "swarm", "hammer") else 0.75)
    print("done:", len(S), "sounds into", os.path.abspath(OUT))
