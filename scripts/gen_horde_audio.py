"""Horde Breakers sound effects, synthesised from scratch (numpy + scipy; no samples, all original): the battle rifle,
SMG, shotgun, minigun, rocket tube, flamer, laser and storm coil; grenades, the airstrike, napalm, the cryo bomb, mortar
shells and the mini nuke; explosions, splats, zombie groans, growls and screeches, bites, crows, acid spit and
splashes, bloaters bursting, hits, coins, lives, medkits, power-ups, recruits, gates good and bad, crates and cages,
the shield, warnings, the boss's stomp, throw and roar, respawns, sector and stage fanfares, a failed sector, the
start, the boss horn, combo stings and the menu sounds. The music is played live in the game (src/horde/music.ts).

usage: python scripts/gen_horde_audio.py [out-dir]          (default: public/audio/arcade)
  Files: sfx_horde_<name>.mp3 (mono). Needs ffmpeg on PATH or the imageio-ffmpeg package.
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
    tmp = os.path.join(tempfile.gettempdir(), f"horde_{name}.wav")
    with wave.open(tmp, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    dst = os.path.join(OUT, f"sfx_horde_{name}.mp3")
    subprocess.run([ffmpeg(), "-y", "-hide_banner", "-loglevel", "error", "-i", tmp, "-codec:a", "libmp3lame", "-b:a", "96k", "-ac", "1", dst], check=True)
    os.remove(tmp)
    print("sfx", name, round(len(y) / SR, 2), "s", flush=True)


def groan(f0, d, rough=0.4):
    """a zombie's moan: a wobbling low voice through a throaty band, with breath"""
    t = tt(d)
    f = f0 * (1 + 0.08 * np.sin(2 * np.pi * 3.1 * t) + 0.05 * np.sin(2 * np.pi * 7.3 * t)) * np.linspace(1.05, 0.9, n_(d))
    ph = 2 * np.pi * np.cumsum(f) / SR
    y = (2 * ((ph / (2 * np.pi)) % 1) - 1) * 0.6 + np.sin(ph * 2) * 0.2
    y = filt(y, "bp", (180, 1200)) + filt(noise(d), "bp", (300, 1800)) * rough * 0.3
    return y * adsr(d, 0.12, 0.3, 0.8, 0.3)


S = {}
# ---------------------------------------------------------------- guns
y = blank(0.16); place(y, burst(0.09, 400, 3800, 0.001, 0.02), 0); place(y, thud(220, 90, 0.07) * 0.8, 0); place(y, burst(0.04, 3000, 9000, 0.001, 0.006) * 0.4, 0.004)
S["gun_rifle"] = y
y = blank(0.07); place(y, burst(0.05, 800, 5200, 0.001, 0.01) * 0.8, 0); place(y, thud(320, 150, 0.04) * 0.4, 0)
S["gun_smg"] = y
y = blank(0.5); place(y, thud(140, 45, 0.25), 0, 1.0); place(y, burst(0.3, 250, 4500, 0.001, 0.08), 0, 1.0); place(y, metal(900, 0.12) * 0.15, 0.2)
S["gun_shotgun"] = verb(y, 0.4, 0.15)
y = blank(0.06); place(y, burst(0.045, 1000, 5200, 0.001, 0.009) * 0.8, 0); place(y, thud(360, 170, 0.03) * 0.3, 0)
S["gun_minigun"] = y
d = 0.9; t = tt(d)
S["gun_rocket"] = filt(noise(d), "bp", (300, 3500)) * np.minimum(1, t / 0.02) * np.exp(-t / 0.35) + thud(150, 60, d) * 0.4
d = 1.0; S["gun_flamer"] = filt(noise(d), "bp", (150, 2400)) * adsr(d, 0.05, 0.3, 0.7, 0.3) * (0.8 + 0.2 * np.sin(2 * np.pi * 13 * tt(d)))
d = 0.8; S["gun_laser"] = (sweep(600, 620, d, "saw", "lin") * 0.3 + sweep(1210, 1230, d, "saw", "lin") * 0.15 + filt(noise(d), "bp", (2000, 6000)) * 0.2) * adsr(d, 0.03, 0.2, 0.8, 0.1)
y = blank(0.45)
for k in range(5): place(y, burst(0.05, 2500, 9000, 0.0005, 0.015) * (1 - k * 0.15), k * 0.03 + RNG.random() * 0.02)
place(y, sweep(1600, 300, 0.4, "saw") * env(0.4, 0.001, 0.12) * 0.25, 0)
S["gun_tesla"] = verb(y, 0.4, 0.2)
# ---------------------------------------------------------------- specials and explosions
y = blank(1.0); place(y, metal(1200, 0.1) * 0.3, 0); place(y, sweep(500, 200, 0.6) * env(0.6, 0.01, 0.2) * 0.3, 0.05); place(y, burst(0.2, 1000, 5000) * 0.3, 0.02)
S["grenade"] = y
y = blank(3.0); place(y, filt(noise(2.4), "bp", (200, 2500)) * adsr(2.4, 0.8, 0.5, 0.7, 0.8) * 0.6, 0); place(y, sweep(180, 120, 2.4, "saw") * adsr(2.4, 0.6, 0.6, 0.6, 0.8) * 0.15, 0)
S["airstrike"] = verb(y, 1.0, 0.25)
y = blank(2.2); place(y, thud(100, 40, 0.5), 0, 0.7); place(y, filt(noise(2.0), "bp", (150, 2200)) * adsr(2.0, 0.05, 0.6, 0.5, 0.8), 0.05, 0.9)
S["napalm"] = verb(y, 0.9, 0.25)
y = blank(1.6); place(y, filt(noise(1.2), "hp", 3000) * env(1.2, 0.01, 0.4) * 0.5, 0)
for i, m in enumerate((88, 91, 95, 100)): place(y, bell(mtof(m), 0.6, 1.4) * 0.25, 0.04 * i)
S["freeze"] = verb(y, 1.0, 0.3)
y = blank(1.2)
for i in range(3): place(y, thud(120, 60, 0.15) * 0.6, i * 0.25); place(y, burst(0.1, 300, 2000) * 0.4, i * 0.25)
S["mortar"] = y
y = blank(4.0); place(y, thud(60, 18, 2.0), 0, 1.0); place(y, filt(noise(3.8), "lp", 900) * np.exp(-tt(3.8) / 1.1), 0, 1.0); place(y, filt(noise(1.0), "hp", 2000) * env(1.0, 0.002, 0.2) * 0.5, 0)
S["nuke"] = verb(y, 1.8, 0.35)
y = blank(1.8); place(y, thud(95, 28, 0.8), 0, 1.0); place(y, filt(noise(1.6), "lp", 2000) * np.exp(-tt(1.6) / 0.33), 0, 1.0); place(y, burst(0.2, 1500, 6000, 0.001, 0.05) * 0.4, 0)
S["boom"] = verb(y, 1.0, 0.25)
y = blank(3.0); place(y, thud(70, 20, 1.4), 0, 1.0); place(y, filt(noise(2.8), "lp", 1300) * np.exp(-tt(2.8) / 0.7), 0, 1.0)
for i in range(6): place(y, filt(noise(0.3), "lp", 900) * env(0.3, 0.01, 0.12) * 0.6, 0.35 + RNG.random() * 1.6)
S["boom_big"] = verb(y, 1.4, 0.3)
# ---------------------------------------------------------------- the horde
y = blank(0.3); place(y, filt(noise(0.2), "lp", 1400) * env(0.2, 0.002, 0.05), 0); place(y, thud(160, 70, 0.12) * 0.6, 0)
S["splat"] = y
S["groan"] = verb(groan(110, 1.6), 0.6, 0.2)
y = groan(70, 1.1, 0.8); S["growl"] = verb(y * (0.7 + 0.3 * np.sign(np.sin(2 * np.pi * 28 * tt(1.1)))), 0.5, 0.2)
S["screech"] = verb(filt(sweep(900, 1500, 0.6, "saw") * adsr(0.6, 0.02, 0.2, 0.6, 0.2), "bp", (600, 4000)) + filt(noise(0.6), "hp", 2500) * env(0.6, 0.01, 0.2) * 0.3, 0.4, 0.2)
y = blank(0.8)
for i in range(2): place(y, filt(sweep(1400, 800, 0.25, "saw"), "bp", (800, 3500)) * env(0.25, 0.01, 0.1) * 0.6, i * 0.32)
S["crow"] = y
y = blank(0.5); place(y, filt(noise(0.3), "bp", (600, 3000)) * env(0.3, 0.01, 0.1), 0); place(y, sweep(400, 900, 0.2) * env(0.2, 0.005, 0.08) * 0.3, 0)
S["spit"] = y
y = blank(1.0); place(y, filt(noise(0.9), "bp", (1500, 6000)) * adsr(0.9, 0.02, 0.3, 0.4, 0.3) * 0.6, 0)
for i in range(6): place(y, sweep(800 + RNG.random() * 800, 300, 0.08) * env(0.08, 0.002, 0.03) * 0.2, 0.1 + RNG.random() * 0.6)
S["acid"] = y
y = blank(0.25); place(y, metal(1500, 0.12) * 0.45, 0); place(y, burst(0.05, 2000, 7000), 0, 0.6)
S["hit"] = y
y = blank(0.6); place(y, thud(200, 60, 0.3), 0, 0.9); place(y, burst(0.3, 400, 3000, 0.001, 0.1) * 0.6, 0); place(y, groan(160, 0.4) * 0.3, 0)
S["hurt"] = y
y = blank(0.4); place(y, filt(noise(0.12), "bp", (800, 4000)) * env(0.12, 0.002, 0.04), 0); place(y, thud(180, 90, 0.1) * 0.5, 0.02); place(y, filt(noise(0.2), "lp", 1200) * env(0.2, 0.01, 0.08) * 0.4, 0.06)
S["bite"] = y
y = blank(0.9); place(y, filt(noise(0.5), "lp", 1500) * env(0.5, 0.002, 0.15), 0, 1.0); place(y, thud(120, 40, 0.3), 0, 0.8); place(y, filt(noise(0.4), "bp", (400, 2500)) * env(0.4, 0.05, 0.15) * 0.5, 0.08)
S["pop"] = verb(y, 0.5, 0.2)
# ---------------------------------------------------------------- pickups and gates
y = blank(0.4); place(y, bell(1976, 0.25) * 0.5, 0); place(y, bell(2637, 0.3) * 0.45, 0.05)
S["coin"] = y
y = blank(0.9)
for i, m in enumerate((72, 76, 79, 84)): place(y, bell(mtof(m), 0.45, 1.2) * 0.4, i * 0.07)
S["life"] = verb(y, 0.5, 0.2)
y = blank(0.8); place(y, metal(900, 0.08) * 0.3, 0)
for i, m in enumerate((74, 78, 81)): place(y, bell(mtof(m), 0.4) * 0.35, 0.12 + i * 0.07)
S["medkit"] = y
y = blank(0.9)
for i, m in enumerate((67, 71, 74, 79, 83, 86)): place(y, synth(m, 0.12) * 0.45, i * 0.05)
S["power"] = verb(y, 0.6, 0.22)
y = blank(1.0)
for i, m in enumerate((67, 72, 76)): place(y, brass(m, 0.18, 2800) * 0.4, i * 0.08)
place(y, whistle(84, 0.3) * 0.25, 0.3)
S["recruit"] = verb(y, 0.6, 0.2)
y = blank(0.7)
for i, m in enumerate((76, 81, 88)): place(y, synth(m, 0.1) * 0.4, i * 0.06)
place(y, filt(noise(0.4), "hp", 3000) * env(0.4, 0.01, 0.15) * 0.2, 0)
S["gate"] = verb(y, 0.5, 0.2)
y = blank(0.7)
for i, m in enumerate((70, 66, 61)): place(y, synth(m, 0.14, 1800) * 0.4, i * 0.08)
S["gate_bad"] = y
y = blank(0.6); place(y, burst(0.15, 300, 3000, 0.001, 0.04), 0, 0.8); place(y, metal(500, 0.15) * 0.25, 0.02)
for i in range(4): place(y, burst(0.04, 800, 4000) * 0.3, 0.05 + RNG.random() * 0.2)
S["crate"] = y
y = blank(0.9); place(y, metal(700, 0.4) * 0.5, 0); place(y, metal(1100, 0.3) * 0.4, 0.05); place(y, whistle(86, 0.3) * 0.2, 0.3)
S["cage"] = verb(y, 0.6, 0.2)
d = 1.0; S["shield"] = verb((sweep(300, 1200, d, "tri") * 0.3 + filt(noise(d), "bp", (2000, 6000)) * 0.15) * adsr(d, 0.05, 0.3, 0.5, 0.3), 0.6, 0.25)
y = blank(1.2)
for i in range(6): place(y, sweep(1500 if i % 2 == 0 else 1100, 1500 if i % 2 == 0 else 1100, 0.14, "square", "lin") * env(0.14, 0.003, 0.1) * 0.35, i * 0.18)
S["warn"] = filt(y, "lp", 5000)
# ---------------------------------------------------------------- the boss
y = blank(1.2); place(y, thud(70, 25, 0.7), 0, 1.0); place(y, filt(noise(0.8), "lp", 600) * env(0.8, 0.005, 0.25), 0, 0.8)
S["stomp"] = verb(y, 0.8, 0.25)
y = blank(1.0); place(y, filt(noise(0.8), "bp", (200, 1500)) * np.sin(np.pi * tt(0.8) / 0.8) ** 2, 0, 0.8); place(y, groan(80, 0.5, 0.8) * 0.5, 0)
S["throw"] = y
y = groan(55, 2.4, 1.2) * 1.2; y = y + filt(noise(2.4), "bp", (100, 800)) * adsr(2.4, 0.2, 0.6, 0.6, 0.8) * 0.4
S["roar"] = verb(y, 1.2, 0.3)
d = 1.2; t = tt(d)
S["respawn"] = filt(noise(d), "bp", (300, 3000)) * np.sin(np.pi * t / d) ** 2 * 0.6 + sweep(300, 900, d, "tri") * env(d, 0.1, 0.6) * 0.18
# ---------------------------------------------------------------- fanfares: snare rolls and brass
y = blank(1.0)
for i in range(8): place(y, burst(0.05, 1200, 5000, 0.001, 0.02) * (0.3 + i * 0.06), i * 0.04)
for i, m in enumerate((62, 67, 71)): place(y, brass(m, 0.22, 2600) * 0.42, 0.35 + i * 0.09)
S["sector"] = verb(y, 0.6, 0.2)
y = blank(1.8)
for i, m in enumerate((67, 72, 76, 79)): place(y, brass(m, 0.2, 2900) * 0.45, i * 0.1)
place(y, brass(84, 0.8, 3200) * 0.5, 0.44)
S["sector_clear"] = verb(y, 0.8, 0.22)
y = blank(3.6)
for i, m in enumerate((60, 64, 67, 72, 67, 72, 76)): place(y, brass(m, 0.22, 2900) * 0.45, i * 0.13)
for m in (72, 76, 79, 84): place(y, brass(m, 1.7, 3300) * 0.3, 0.95)
place(y, thud(90, 40, 0.6), 0.95, 0.6)
S["stage_clear"] = verb(y, 1.3, 0.3)
y = blank(1.4)
for i, m in enumerate((67, 63, 60, 55)): place(y, brass(m, 0.3, 1800) * 0.5, i * 0.22)
S["fail"] = verb(y, 0.8, 0.2)
d = 1.6; y = filt(noise(d), "bp", (100, 1400)) * adsr(d, 0.5, 0.4, 0.6, 0.4) * 0.5
place(y, brass(62, 0.4, 2600) * 0.4, 0.8); place(y, brass(69, 0.6, 2900) * 0.45, 0.98)
S["start"] = verb(y, 0.8, 0.2)
y = blank(2.6); place(y, brass(41, 1.2, 1200) * 0.6, 0); place(y, brass(44, 1.2, 1200) * 0.5, 1.0); place(y, thud(55, 25, 1.0), 0, 0.7)
S["boss"] = verb(y, 1.3, 0.3)
y = blank(0.7)
for i, m in enumerate((79, 83, 86, 91)): place(y, synth(m, 0.1) * 0.42, i * 0.06)
S["combo"] = verb(y, 0.5, 0.2)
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
    for k, v in S.items(): write(k, v, peak=0.85 if k not in ("gun_flamer", "gun_laser", "respawn", "gun_rocket", "airstrike", "whoosh", "groan") else 0.75)
    print("done:", len(S), "sounds into", os.path.abspath(OUT))
