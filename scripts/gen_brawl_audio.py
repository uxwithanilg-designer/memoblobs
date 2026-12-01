"""Skybrawl Aces sound effects, synthesised from scratch (numpy + scipy; no samples, all original): machine guns
(twin and quad), the thumping cannon, the buzzing gatling, scatter flak, the tracer lance, lightning and the sunbeam,
rockets, swarms and the thunderbolt, bomb drops with their whistle, explosions big and small, splashes, flak bursts,
hits on the airframe, the "ping" of your bullets landing, balloons popping, planes going down, crashes, coins, rings,
lives, repairs, power-ups, ammo, the shield, turbo, the flip and the roll, the warnings, respawns, round and stage
fanfares, a failed round, the start, the boss and ace horns, takedown stings and the menu sounds. The music and the
engine are played live in the game (src/brawl/music.ts, src/brawl/sound.ts), so there are no music files.

usage: python scripts/gen_brawl_audio.py [out-dir]          (default: public/audio/arcade)
  Files: sfx_brawl_<name>.mp3 (mono). Needs ffmpeg on PATH or the imageio-ffmpeg package.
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


def whistle(m, d):
    f = mtof(m); t = tt(d)
    return np.sin(2 * np.pi * f * t + 0.03 * np.sin(2 * np.pi * 5.5 * t) * f / 5.5 / 2) * adsr(d, 0.02, 0.1, 0.8, 0.06)


def synth(m, d, cut=3200):
    f = mtof(m)
    y = sweep(f, f, d, "square", "lin") * 0.4 + sweep(f * 1.01, f * 1.01, d, "saw", "lin") * 0.6
    return filt(y, "lp", cut) * adsr(d, 0.01, 0.15, 0.6, 0.08)


def thud(f0=110, f1=40, d=0.3): return sweep(f0, f1, d) * env(d, 0.002, d * 0.35)
def burst(d, lo, hi, a=0.001, dec=0.03): return filt(noise(d), "bp", (lo, hi)) * env(d, a, dec)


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
    tmp = os.path.join(tempfile.gettempdir(), f"brawl_{name}.wav")
    with wave.open(tmp, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    dst = os.path.join(OUT, f"sfx_brawl_{name}.mp3")
    subprocess.run([ffmpeg(), "-y", "-hide_banner", "-loglevel", "error", "-i", tmp, "-codec:a", "libmp3lame", "-b:a", "96k", "-ac", "1", dst], check=True)
    os.remove(tmp)
    print("sfx", name, round(len(y) / SR, 2), "s", flush=True)


S = {}
# ---------------------------------------------------------------- guns: old-style machine guns with a wooden rattle
y = blank(0.11); place(y, burst(0.07, 500, 3400, 0.001, 0.016), 0); place(y, thud(260, 110, 0.05) * 0.7, 0); place(y, burst(0.03, 3000, 8000, 0.001, 0.006) * 0.4, 0.004)
S["gun_mg"] = y
y = blank(0.12)
for k in range(2): place(y, burst(0.06, 600, 4000, 0.001, 0.012) * 0.8, k * 0.028); place(y, thud(300, 140, 0.04) * 0.5, k * 0.028)
S["gun_mg2"] = y
y = blank(0.4); place(y, thud(150, 46, 0.28), 0, 1.0); place(y, burst(0.22, 250, 2200, 0.001, 0.07), 0); place(y, metal(420, 0.15) * 0.15, 0.012)
S["gun_cannon"] = y
y = blank(0.06); place(y, burst(0.045, 1000, 5200, 0.001, 0.01) * 0.8, 0); place(y, thud(340, 160, 0.03) * 0.35, 0)
S["gun_buzz"] = y
y = blank(0.5); place(y, thud(130, 50, 0.25), 0, 1.0); place(y, burst(0.35, 300, 5000, 0.001, 0.09), 0, 1.0)
for k in range(5): place(y, burst(0.04, 2000, 7000, 0.001, 0.01) * 0.3, 0.03 + RNG.random() * 0.08)
S["gun_scatter"] = y
y = blank(0.25); place(y, sweep(2600, 700, 0.14, "square") * env(0.14, 0.001, 0.05) * 0.35, 0); place(y, burst(0.1, 1500, 7000, 0.001, 0.03) * 0.6, 0)
S["gun_lance"] = filt(y, "lp", 8000)
y = blank(0.5)
for k in range(5): place(y, burst(0.05, 2500, 9000, 0.0005, 0.015) * (1 - k * 0.15), k * 0.035 + RNG.random() * 0.02)
place(y, sweep(1800, 300, 0.4, "saw") * env(0.4, 0.001, 0.12) * 0.25, 0)
S["gun_tesla"] = verb(y, 0.4, 0.2)
d = 0.6; t = tt(d)
S["gun_beam"] = (sweep(420, 440, d, "saw", "lin") * 0.3 + sweep(842, 860, d, "saw", "lin") * 0.2 + filt(noise(d), "bp", (1500, 5000)) * 0.25) * adsr(d, 0.03, 0.2, 0.8, 0.1)
# ---------------------------------------------------------------- rockets and bombs
d = 1.0; t = tt(d)
S["rocket"] = filt(noise(d), "bp", (500, 4500)) * np.minimum(1, t / 0.02) * np.exp(-t / 0.4) + sweep(900, 260, d, "saw") * env(d, 0.004, 0.22) * 0.18
y = blank(1.3)
for i in range(6): place(y, S["rocket"][: n_(0.7)] * 0.5, i * 0.07)
S["swarm"] = y
d = 1.4; t = tt(d)
S["bolt"] = place(filt(noise(d), "bp", (120, 2200)) * np.minimum(1, t / 0.05) * np.exp(-t / 0.6) * 1.2, thud(110, 36, 0.5), 0, 0.7)
y = blank(1.3); place(y, metal(380, 0.1) * 0.35, 0); place(y, sweep(1900, 700, 1.2) * adsr(1.2, 0.1, 0.4, 0.6, 0.2) * 0.22, 0.06)
S["bomb"] = y
y = blank(1.8); place(y, thud(95, 28, 0.8), 0, 1.0); place(y, filt(noise(1.6), "lp", 2000) * np.exp(-tt(1.6) / 0.33), 0, 1.0); place(y, burst(0.2, 1500, 6000, 0.001, 0.05) * 0.4, 0)
S["boom"] = verb(y, 1.0, 0.25)
y = blank(3.0); place(y, thud(70, 20, 1.4), 0, 1.0); place(y, filt(noise(2.8), "lp", 1300) * np.exp(-tt(2.8) / 0.7), 0, 1.0)
for i in range(6): place(y, filt(noise(0.3), "lp", 900) * env(0.3, 0.01, 0.12) * 0.6, 0.35 + RNG.random() * 1.6)
S["boom_big"] = verb(y, 1.4, 0.3)
y = blank(1.6); place(y, thud(80, 30, 0.4) * 0.8, 0); place(y, filt(noise(1.4), "bp", (300, 5000)) * adsr(1.4, 0.01, 0.3, 0.3, 0.6), 0, 0.9)
for i in range(10): place(y, filt(noise(0.08), "hp", 2500) * env(0.08, 0.002, 0.03) * 0.3, 0.2 + RNG.random() * 0.9)
S["splash"] = verb(y, 0.6, 0.2)
y = blank(0.8); place(y, burst(0.45, 180, 2400, 0.001, 0.11), 0, 1.0); place(y, thud(170, 55, 0.22) * 0.55, 0)
S["flak"] = verb(y, 0.7, 0.25)
y = blank(0.25); place(y, metal(1500, 0.12) * 0.45, 0); place(y, burst(0.05, 2000, 7000), 0, 0.6)
S["hit"] = y
y = blank(0.6); place(y, thud(200, 60, 0.3), 0, 0.9); place(y, metal(620, 0.3) * 0.4, 0); place(y, burst(0.3, 400, 3000, 0.001, 0.1) * 0.6, 0)
S["hurt"] = y
y = blank(0.18); place(y, sweep(2900, 2500, 0.1) * env(0.1, 0.001, 0.035) * 0.5, 0); place(y, metal(2200, 0.06) * 0.25, 0)
S["ping"] = y
y = blank(0.6); place(y, burst(0.08, 600, 6000, 0.0005, 0.02) * 1.2, 0); place(y, filt(noise(0.5), "lp", 1200) * env(0.5, 0.002, 0.12) * 0.6, 0.01); place(y, sweep(500, 120, 0.3) * env(0.3, 0.002, 0.1) * 0.4, 0)
S["pop"] = y
# ---------------------------------------------------------------- down, crash
y = blank(2.2); place(y, sweep(1100, 160, 1.6, "saw") * env(1.6, 0.02, 0.8) * 0.14, 0); place(y, thud(100, 30, 0.6), 0.1, 0.9); place(y, filt(noise(1.6), "lp", 1600) * np.exp(-tt(1.6) / 0.4), 0.1, 0.9)
S["down"] = verb(y, 1.0, 0.25)
y = blank(2.2); place(y, thud(80, 22, 0.9), 0, 1.0); place(y, filt(noise(2.0), "lp", 2200) * np.exp(-tt(2.0) / 0.5), 0, 1.0)
for i in range(6): place(y, metal(380 + RNG.random() * 800, 0.3) * 0.2, 0.1 + RNG.random() * 0.8)
S["crash"] = verb(y, 1.1, 0.3)
# ---------------------------------------------------------------- pickups
y = blank(0.4); place(y, bell(1976, 0.25) * 0.5, 0); place(y, bell(2637, 0.3) * 0.45, 0.05)
S["coin"] = y
y = blank(0.8)
for i, m in enumerate((79, 83, 86, 91)): place(y, bell(mtof(m), 0.35, 0.8) * 0.4, i * 0.04)
place(y, filt(noise(0.5), "hp", 4000) * env(0.5, 0.02, 0.15) * 0.15, 0)
S["ring"] = verb(y, 0.5, 0.2)
y = blank(0.9)
for i, m in enumerate((72, 76, 79, 84)): place(y, bell(mtof(m), 0.45, 1.2) * 0.4, i * 0.07)
S["life"] = verb(y, 0.5, 0.2)
y = blank(0.9); place(y, metal(900, 0.1) * 0.3, 0); place(y, metal(1250, 0.1) * 0.3, 0.12)
for i, m in enumerate((72, 76, 79)): place(y, bell(mtof(m), 0.4) * 0.35, 0.25 + i * 0.07)
S["repair"] = y
y = blank(0.9)
for i, m in enumerate((67, 71, 74, 79, 83, 86)): place(y, synth(m, 0.12) * 0.45, i * 0.05)
S["power"] = verb(y, 0.6, 0.22)
y = blank(0.45); place(y, metal(700, 0.12) * 0.4, 0); place(y, metal(950, 0.1) * 0.4, 0.09); place(y, thud(220, 140, 0.08), 0.16, 0.4)
S["ammo"] = y
d = 1.0; y = (sweep(300, 1200, d, "tri") * 0.3 + filt(noise(d), "bp", (2000, 6000)) * 0.15) * adsr(d, 0.05, 0.3, 0.5, 0.3)
S["shield"] = verb(y, 0.6, 0.25)
d = 1.2; t = tt(d)
S["turbo"] = filt(noise(d), "bp", (150, 2200)) * adsr(d, 0.12, 0.4, 0.7, 0.4) + sweep(80, 160, d, "saw") * adsr(d, 0.15, 0.3, 0.6, 0.4) * 0.25
d = 1.2; t = tt(d)
S["flip"] = filt(noise(d), "bp", (300, 2500)) * np.sin(np.pi * t / d) ** 2 * 0.8 + sweep(220, 480, d, "tri") * np.sin(np.pi * t / d) * 0.2
d = 0.6; t = tt(d)
S["roll"] = filt(noise(d), "bp", (600, 4000)) * np.sin(np.pi * t / d) ** 1.5 * (0.6 + 0.4 * np.sin(2 * np.pi * 9 * t))
y = blank(1.2)
for i in range(6): place(y, sweep(1500 if i % 2 == 0 else 1100, 1500 if i % 2 == 0 else 1100, 0.14, "square", "lin") * env(0.14, 0.003, 0.1) * 0.35, i * 0.18)
S["warn"] = filt(y, "lp", 5000)
y = blank(1.0)
for i in range(2): place(y, sweep(800, 800, 0.2, "square", "lin") * env(0.2, 0.005, 0.15) * 0.3, i * 0.45); place(y, sweep(600, 600, 0.2, "square", "lin") * env(0.2, 0.005, 0.15) * 0.3, i * 0.45 + 0.22)
S["pullup"] = filt(y, "lp", 4000)
d = 1.2; t = tt(d)
S["respawn"] = filt(noise(d), "bp", (300, 3000)) * np.sin(np.pi * t / d) ** 2 * 0.6 + sweep(300, 900, d, "tri") * env(d, 0.1, 0.6) * 0.18
# ---------------------------------------------------------------- fanfares: bright air-show brass and a whistle
y = blank(1.0)
for i, m in enumerate((67, 72, 76)): place(y, brass(m, 0.22, 2800) * 0.45, i * 0.09)
place(y, whistle(84, 0.35) * 0.25, 0.3)
S["round"] = verb(y, 0.6, 0.2)
y = blank(1.8)
for i, m in enumerate((67, 72, 76, 79)): place(y, brass(m, 0.2, 2900) * 0.45, i * 0.1)
place(y, brass(84, 0.8, 3200) * 0.5, 0.44); place(y, bell(mtof(96), 0.6) * 0.2, 0.44)
S["round_clear"] = verb(y, 0.8, 0.22)
y = blank(3.6)
for i, m in enumerate((60, 64, 67, 72, 67, 72, 76)): place(y, brass(m, 0.22, 2900) * 0.45, i * 0.13)
for m in (72, 76, 79, 84): place(y, brass(m, 1.7, 3300) * 0.3, 0.95)
for i in range(8): place(y, bell(mtof(84 + (i % 4) * 3), 0.5) * 0.15, 1.0 + i * 0.12)
place(y, thud(90, 40, 0.6), 0.95, 0.6)
S["stage_clear"] = verb(y, 1.3, 0.3)
y = blank(1.4)
for i, m in enumerate((67, 63, 60, 55)): place(y, brass(m, 0.3, 1800) * 0.5, i * 0.22)
S["fail"] = verb(y, 0.8, 0.2)
d = 1.6; y = filt(noise(d), "bp", (100, 1400)) * adsr(d, 0.5, 0.4, 0.6, 0.4) * 0.5
place(y, brass(67, 0.4, 2600) * 0.4, 0.8); place(y, brass(72, 0.6, 2900) * 0.45, 0.98)
S["start"] = verb(y, 0.8, 0.2)
y = blank(2.6); place(y, brass(43, 1.2, 1200) * 0.6, 0); place(y, brass(46, 1.2, 1200) * 0.5, 1.0); place(y, thud(60, 30, 1.0), 0, 0.7)
S["boss"] = verb(y, 1.3, 0.3)
y = blank(2.0)
for i, m in enumerate((72, 79, 84)): place(y, brass(m, 0.3 if i < 2 else 0.9, 3000) * 0.45, i * 0.16)
place(y, whistle(91, 0.5) * 0.3, 0.6)
S["ace"] = verb(y, 1.0, 0.28)
y = blank(0.6); place(y, brass(79, 0.12, 3000) * 0.4, 0); place(y, brass(84, 0.3, 3200) * 0.45, 0.09)
S["kill"] = verb(y, 0.4, 0.18)
y = blank(0.8)
for i, m in enumerate((79, 83, 86, 91)): place(y, brass(m, 0.12 if i < 3 else 0.35, 3200) * 0.42, i * 0.07)
S["streak"] = verb(y, 0.5, 0.2)
# ---------------------------------------------------------------- menus
y = blank(0.12); place(y, sweep(1500, 1150, 0.06, "square", "lin") * env(0.06, 0.002, 0.03) * 0.3, 0)
S["tap"] = y
y = blank(0.5); place(y, sweep(480, 1100, 0.18, "tri") * env(0.18, 0.005, 0.08) * 0.4, 0); place(y, burst(0.1, 1500, 5000) * 0.3, 0.02)
S["open"] = y
y = blank(0.8); place(y, bell(1568, 0.4) * 0.4, 0); place(y, bell(2093, 0.5) * 0.4, 0.08); place(y, metal(900, 0.1) * 0.3, 0)
S["buy"] = y
y = blank(0.9)
for i, m in enumerate((72, 76, 79, 84)): place(y, synth(m, 0.12) * 0.45, i * 0.06)
S["upgrade"] = verb(y, 0.6, 0.2)
y = blank(0.5); place(y, metal(1500, 0.08) * 0.4, 0); place(y, metal(1100, 0.1) * 0.35, 0.08)
S["equip"] = y
d = 1.1; t = tt(d)
S["whoosh"] = filt(noise(d), "bp", (250, 3000)) * np.sin(np.pi * t / d) ** 2 * 0.8

if __name__ == "__main__":
    for k, v in S.items(): write(k, v, peak=0.85 if k not in ("turbo", "respawn", "rocket", "swarm", "bolt", "flip", "roll", "whoosh") else 0.75)
    print("done:", len(S), "sounds into", os.path.abspath(OUT))
