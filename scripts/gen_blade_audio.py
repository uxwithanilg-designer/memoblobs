"""Stormblade Royale sound effects, synthesised from scratch (numpy + scipy; no samples, all original): blade swings
light, heavy and fast, hits, crits and clangs, the charge-up, the dash strike and blocks; pistol shots, crossbow bolts,
the blunderbuss, magic bolts, fireballs, the hand-cannon and lightning; every champion's special (fire nova, shadow
blink, earth slam, javelin, thunderstorm, cannon barrage, whirlwind, sun aegis, shadow clones, grenades, frost ring,
void rift); bombs and blasts; footsteps, hurts, knock-outs, revives and level-ups; monster growls, screeches, bones,
squishes and howls, rivals falling, the crowd and the storm; chests, gold, gems, potions, power-ups, lives, the crown,
obelisks rising and falling, spawns, the boss's roar and slam, warnings, round and stage fanfares, the victory horns,
the portal and the menu sounds. The music is played live in the game (src/blade/music.ts).

usage: python scripts/gen_blade_audio.py [out-dir]          (default: public/audio/arcade)
  Files: sfx_blade_<name>.mp3 (mono). Needs ffmpeg on PATH or the imageio-ffmpeg package.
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
RNG = np.random.default_rng(20261206)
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
    """air cut by a blade: a band of noise that sweeps up then away"""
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
    tmp = os.path.join(tempfile.gettempdir(), f"blade_{name}.wav")
    with wave.open(tmp, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    dst = os.path.join(OUT, f"sfx_blade_{name}.mp3")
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


S = {}
# ---------------------------------------------------------------- blades
y = whoosh(0.26, 420, 2400); place(y, metal(2900, 0.12) * 0.06, 0.08); S["swing"] = y
y = whoosh(0.4, 220, 1300, 1.2); place(y, sweep(160, 80, 0.32) * env(0.32, 0.02, 0.15) * 0.4, 0.04); S["swing_heavy"] = y
S["swing_fast"] = whoosh(0.16, 900, 3600, 0.8)
y = blank(0.3); place(y, burst(0.06, 2200, 8500, 0.0005, 0.02), 0, 0.9); place(y, thud(220, 80, 0.12) * 0.8, 0); place(y, metal(1900, 0.16) * 0.14, 0.004); S["hit"] = y
y = blank(0.5); place(y, burst(0.08, 900, 6000, 0.0006, 0.03), 0, 1.0); place(y, thud(130, 40, 0.32) * 1.2, 0); place(y, metal(1100, 0.3) * 0.2, 0); S["hit_heavy"] = verb(y, 0.4, 0.15)
y = blank(0.6); place(y, burst(0.08, 2000, 10000, 0.0005, 0.03), 0); place(y, thud(150, 40, 0.35) * 1.1, 0); place(y, metal(1700, 0.4) * 0.25, 0); place(y, arp([86, 93, 98], 0.03, 0.2, "bell", 0.2), 0.05); S["crit"] = verb(y, 0.5, 0.2)
y = blank(0.5); place(y, metal(1250, 0.45), 0, 0.7); place(y, burst(0.04, 3000, 9000), 0, 0.6); S["clang"] = y
t = tt(1.0); y = sweep(120, 620, 1.0, "saw") * adsr(1.0, 0.8, 0.1, 0.9, 0.05) * 0.18 * (0.7 + 0.3 * np.sin(2 * np.pi * 18 * t)); place(y, filt(noise(1.0), "bp", (600, 3000)) * adsr(1.0, 0.8, 0.1, 0.8, 0.05) * 0.2, 0); S["charge"] = y
y = blank(0.4); place(y, whoosh(0.32, 3000, 600, 1.1), 0); place(y, thud(140, 60, 0.18) * 0.5, 0); S["dash"] = y
y = blank(0.35); place(y, metal(1600, 0.3) * 0.5, 0); place(y, burst(0.05, 1500, 6000), 0, 0.5); S["block"] = y
# ---------------------------------------------------------------- guns, bows, magic
y = blank(0.2); place(y, burst(0.035, 1300, 9500, 0.0004, 0.01), 0, 0.7); place(y, thud(240, 100, 0.07) * 0.7, 0); place(y, filt(noise(0.15), "lp", 2200) * env(0.15, 0.002, 0.04) * 0.4, 0.004); S["shot"] = filt(verb(y, 0.25, 0.12), "hp", 150)
y = blank(0.3); place(y, sweep(900, 200, 0.06) * env(0.06, 0.001, 0.03) * 0.4, 0); place(y, whoosh(0.22, 1600, 3800, 0.5), 0.02); place(y, metal(2600, 0.05) * 0.2, 0); S["bolt"] = y
y = blank(0.6); place(y, thud(130, 40, 0.3) * 1.1, 0); place(y, burst(0.3, 250, 5000, 0.001, 0.08), 0, 1.0); S["blunder"] = verb(y, 0.4, 0.16)
y = blank(0.4); place(y, sweep(500, 1600, 0.12, "tri") * env(0.12, 0.005, 0.06) * 0.4, 0); place(y, sweep(1600, 700, 0.25) * env(0.25, 0.003, 0.1) * 0.4, 0.08); place(y, filt(noise(0.3), "hp", 4000) * env(0.3, 0.005, 0.1) * 0.15, 0); S["magic"] = verb(y, 0.4, 0.25)
y = blank(0.6); place(y, filt(noise(0.5), "lp", 2000) * adsr(0.5, 0.02, 0.15, 0.6, 0.2) * 0.8, 0); place(y, sweep(320, 120, 0.4) * env(0.4, 0.01, 0.15) * 0.4, 0); S["fireball"] = y
y = blank(0.9); place(y, thud(90, 30, 0.5) * 1.3, 0); place(y, burst(0.2, 300, 6000, 0.001, 0.05), 0, 0.8); place(y, filt(noise(0.7), "lp", 900) * env(0.7, 0.01, 0.25) * 0.5, 0.02); S["cannon"] = verb(y, 0.6, 0.22)
y = blank(0.35); [place(y, burst(0.02, 2500, 11000, 0.0003, 0.006) * (0.5 + RNG.random() * 0.5), RNG.random() * 0.25) for _ in range(10)]; S["arc"] = y
# ---------------------------------------------------------------- specials
y = blank(1.4); place(y, sweep(200, 1200, 0.3, "saw") * adsr(0.3, 0.25, 0.05, 0.9, 0.02) * 0.2, 0); place(y, explosion(1.1, 80, 3600), 0.25); place(y, filt(noise(0.8), "bp", (500, 3000)) * env(0.8, 0.01, 0.3) * 0.5, 0.25); S["nova"] = y
y = blank(0.6); place(y, sweep(2400, 400, 0.2) * env(0.2, 0.002, 0.08) * 0.4, 0); place(y, sweep(400, 2400, 0.2) * env(0.2, 0.002, 0.08) * 0.4, 0.18); place(y, filt(noise(0.4), "hp", 3000) * env(0.4, 0.01, 0.12) * 0.2, 0); S["blink"] = verb(y, 0.4, 0.3)
y = blank(1.2); place(y, thud(70, 22, 0.8) * 1.3, 0); place(y, filt(noise(1.0), "lp", 600) * env(1.0, 0.005, 0.35), 0, 0.9); place(y, burst(0.2, 300, 3000, 0.001, 0.06) * 0.6, 0); S["slam"] = verb(y, 0.7, 0.2)
y = blank(0.7); place(y, whoosh(0.5, 300, 3200, 1.0), 0); place(y, sweep(800, 2400, 0.3, "tri") * env(0.3, 0.01, 0.1) * 0.25, 0); place(y, burst(0.05, 2000, 9000) * 0.4, 0.45); S["javelin"] = y
y = blank(2.0); [place(y, burst(0.04, 1500, 12000, 0.0003, 0.012) * 0.9, 0.1 + i * 0.25 + RNG.random() * 0.08) for i in range(7)]; place(y, filt(noise(2.0), "lp", 400) * adsr(2.0, 0.2, 0.6, 0.6, 0.5) * 0.6, 0); S["storm"] = verb(y, 0.9, 0.3)
y = blank(2.2); [place(y, explosion(0.6, 80, 3000) * 0.6, 0.3 + i * 0.22) for i in range(6)]; [place(y, thud(160, 60, 0.12) * 0.5, i * 0.08) for i in range(3)]; S["barrage"] = y
y = blank(1.3); [place(y, whoosh(0.3, 500, 2200, 0.8), i * 0.24) for i in range(5)]; S["whirl"] = y
y = blank(1.4); place(y, arp([72, 79, 84, 88, 91], 0.08, 0.6, "bell", 0.35), 0); place(y, sweep(300, 900, 0.8, "sine") * adsr(0.8, 0.2, 0.3, 0.7, 0.3) * 0.2, 0); S["aegis"] = verb(y, 0.8, 0.35)
y = blank(1.0); [place(y, whoosh(0.14, 2000, 5000, 0.6), 0.12 + i * 0.2) for i in range(3)]; [place(y, burst(0.04, 2000, 9000) * 0.5, 0.2 + i * 0.2) for i in range(3)]; S["clones"] = y
y = blank(0.5); place(y, whoosh(0.3, 400, 1400, 0.6), 0); [place(y, metal(3000, 0.05) * 0.2, 0.25 + i * 0.05) for i in range(3)]; S["grenade"] = y
y = blank(1.3); place(y, sweep(2600, 600, 0.5, "tri") * env(0.5, 0.005, 0.2) * 0.3, 0); [place(y, bell(mtof(96 + k * 2), 0.6, 1.4) * 0.18, 0.05 + k * 0.05) for k in range(5)]; place(y, filt(noise(0.9), "hp", 3000) * env(0.9, 0.01, 0.35) * 0.4, 0); S["freeze"] = verb(y, 0.8, 0.35)
t = tt(1.8); y = sweep(150, 40, 1.8) * (0.6 + 0.4 * np.sin(2 * np.pi * (3 + t * 5) * t)) * adsr(1.8, 0.2, 0.5, 0.9, 0.3); y = y + filt(noise(1.8), "bp", (200, 900)) * 0.25 * np.sin(np.pi * t / 1.8); S["rift"] = verb(y, 0.8, 0.3)
# ---------------------------------------------------------------- bombs
S["throw"] = whoosh(0.28, 450, 1500, 0.8)
S["boom"] = explosion(1.0, 65, 2800)
S["boom_big"] = explosion(2.0, 45, 2100)
y = blank(1.2); place(y, explosion(0.8, 90, 4000) * 0.6, 0); [place(y, bell(mtof(98 + k * 3), 0.5, 1.4) * 0.15, 0.05 + k * 0.04) for k in range(5)]; S["frost"] = verb(y, 0.7, 0.3)
y = blank(1.8); [place(y, burst(0.05, 1200, 12000, 0.0003, 0.015) * 0.9, 0.05 + i * 0.12) for i in range(6)]; place(y, thud(80, 30, 1.2) * 1.0, 0.05); S["thunder"] = verb(y, 0.9, 0.3)
y = blank(1.2); place(y, filt(noise(1.0), "bp", (300, 2500)) * adsr(1.0, 0.05, 0.3, 0.6, 0.4) * 0.6, 0); [place(y, sweep(300 + RNG.random() * 300, 200, 0.1) * env(0.1, 0.005, 0.05) * 0.3, 0.1 + RNG.random() * 0.8) for _ in range(8)]; S["poison"] = y
y = blank(1.4); place(y, arp([76, 83, 88, 95], 0.06, 0.5, "bell", 0.35), 0); place(y, explosion(0.9, 90, 4200) * 0.6, 0.15); S["holy"] = verb(y, 0.8, 0.35)
# ---------------------------------------------------------------- bodies
y = blank(0.08); place(y, thud(160, 90, 0.05) * 0.6, 0); place(y, burst(0.03, 1000, 4000, 0.001, 0.008) * 0.3, 0); S["step"] = y
y = blank(0.4); place(y, thud(190, 60, 0.18), 0, 0.9); place(y, burst(0.06, 800, 4000, 0.001, 0.02), 0, 0.6); place(y, zap(600, 150, 0.28, "square") * 0.2, 0.02); S["hurt"] = y
S["down"] = verb(arp([69, 64, 60, 57, 52], 0.1, 0.32, "synth", 0.45), 0.5, 0.25)
y = blank(1.0); place(y, arp([60, 67, 72, 76, 79, 84], 0.05, 0.3, "bell", 0.35), 0); place(y, whoosh(0.6, 300, 3000, 0.5), 0); S["revive"] = verb(y, 0.6, 0.3)
y = blank(1.2); place(y, arp([72, 76, 79, 84, 88, 91], 0.06, 0.5, "bell", 0.4), 0); place(y, sweep(400, 1600, 0.6, "tri") * env(0.6, 0.05, 0.3) * 0.15, 0); S["levelup"] = verb(y, 0.7, 0.3)
t = tt(0.7); f = 90 * (1 + 0.2 * np.sin(2 * np.pi * 7 * t)); ph = 2 * np.pi * np.cumsum(f) / SR; y = np.tanh(np.sin(ph) * 3) * 0.5 + filt(noise(0.7), "bp", (150, 900)) * 0.4; S["growl"] = filt(y, "lp", 1800) * adsr(0.7, 0.05, 0.2, 0.8, 0.2)
t = tt(0.5); y = sweep(2400, 1200, 0.5, "saw") * (0.6 + 0.4 * np.sin(2 * np.pi * 30 * t)) * adsr(0.5, 0.01, 0.2, 0.6, 0.2) * 0.4; S["screech"] = filt(y, "bp", (800, 5000))
y = blank(0.5); [place(y, burst(0.03, 1500, 6000, 0.0005, 0.01) * 0.6, i * 0.05 + RNG.random() * 0.02) for i in range(7)]; place(y, metal(2200, 0.1) * 0.15, 0); S["bones"] = y
t = tt(0.4); f = 300 * np.exp(-t * 6) + 90; ph = 2 * np.pi * np.cumsum(f) / SR; y = np.sin(ph + 2.5 * np.sin(ph * 0.5)) * env(0.4, 0.004, 0.12); S["squish"] = y
t = tt(1.2); f = 420 * (1 + 0.5 * np.sin(np.pi * t / 1.2)) ; ph = 2 * np.pi * np.cumsum(f) / SR; y = (np.sin(ph) * 0.6 + np.sin(ph * 2.01) * 0.2) * adsr(1.2, 0.1, 0.4, 0.8, 0.4); S["howl"] = verb(filt(y, "lp", 2500), 0.7, 0.3)
y = blank(1.2); place(y, thud(110, 40, 0.4), 0, 0.9); place(y, metal(900, 0.5) * 0.3, 0.02); place(y, arp([67, 62, 58], 0.1, 0.3, "synth", 0.3), 0.15); S["rival_down"] = verb(y, 0.6, 0.25)
y = filt(noise(1.6), "bp", (300, 2600)) * adsr(1.6, 0.3, 0.6, 0.7, 0.5); [place(y, sweep(600 + RNG.random() * 600, 900, 0.3, "tri") * env(0.3, 0.05, 0.15) * 0.08, RNG.random()) for _ in range(10)]; S["crowd"] = y * 0.7
t = tt(2.0); y = filt(noise(2.0), "bp", (200, 1400)) * (0.5 + 0.5 * np.sin(2 * np.pi * 0.7 * t)) * adsr(2.0, 0.4, 0.6, 0.8, 0.6); S["storm_wind"] = y
# ---------------------------------------------------------------- loot and world
y = blank(1.1); place(y, metal(500, 0.3) * 0.4, 0); place(y, thud(120, 60, 0.2) * 0.6, 0); [place(y, bell(mtof(m), 0.3, 1.3) * 0.25, 0.2 + i * 0.06) for i, m in enumerate([79, 84, 88, 91, 96])]; S["chest"] = verb(y, 0.5, 0.25)
y = blank(0.3); place(y, bell(mtof(91), 0.22, 1.3) * 0.45, 0); place(y, bell(mtof(98), 0.22, 1.3) * 0.35, 0.05); S["coin"] = y
y = blank(0.45); place(y, bell(mtof(96), 0.35, 1.5) * 0.4, 0); place(y, bell(mtof(103), 0.35, 1.5) * 0.3, 0.06); place(y, sweep(2000, 4000, 0.2, "tri") * env(0.2, 0.01, 0.08) * 0.08, 0); S["gem"] = y
y = blank(0.7); [place(y, sweep(500 + i * 80, 700 + i * 80, 0.08) * env(0.08, 0.005, 0.05) * 0.3, i * 0.08) for i in range(4)]; place(y, arp([72, 79, 84], 0.07, 0.3, "bell", 0.3), 0.32); S["potion"] = y
y = arp([60, 64, 67, 72, 76, 79, 84], 0.04, 0.14); place(y, whoosh(0.3, 600, 3200, 0.35), 0); S["power"] = y
S["life"] = verb(arp([72, 76, 79, 84, 88, 91], 0.07, 0.45, "bell", 0.45), 0.5, 0.25)
y = blank(1.4); place(y, brass(72, 0.5) * 0.35, 0); place(y, brass(79, 0.5) * 0.3, 0.12); place(y, brass(84, 0.8) * 0.3, 0.24); place(y, bell(mtof(96), 0.8, 1.3) * 0.2, 0.3); S["crown"] = verb(y, 0.8, 0.3)
y = blank(1.0); place(y, sweep(150, 900, 0.6, "saw") * adsr(0.6, 0.4, 0.1, 0.9, 0.05) * 0.2, 0); place(y, filt(noise(0.8), "bp", (400, 3000)) * env(0.8, 0.1, 0.3) * 0.3, 0.2); S["obelisk"] = y
y = blank(2.0); place(y, sweep(1200, 200, 0.8, "saw") * env(0.8, 0.01, 0.3) * 0.15, 0); [place(y, burst(0.06, 300, 3000, 0.002, 0.03) * 0.4, 0.1 + RNG.random() * 0.6) for _ in range(8)]; place(y, explosion(1.1, 50, 2400), 0.7); S["obelisk_fall"] = y
y = blank(0.7); place(y, sweep(200, 1400, 0.4, "square") * env(0.4, 0.02, 0.2) * 0.18, 0); place(y, burst(0.2, 800, 5000, 0.005, 0.08) * 0.5, 0.05); place(y, thud(160, 60, 0.2) * 0.5, 0.05); S["spawn"] = verb(y, 0.4, 0.2)
t = tt(1.6); f = 110 * (1 + 0.12 * np.sin(2 * np.pi * 8 * t)) * np.linspace(1.25, 0.65, n_(1.6)); ph = 2 * np.pi * np.cumsum(f) / SR
y = np.tanh((2 * ((ph / (2 * np.pi)) % 1) - 1) * 3.4) * 0.6 + filt(noise(1.6), "bp", (150, 1300)) * 0.45; y = filt(y, "bp", (90, 2400)) * adsr(1.6, 0.12, 0.4, 0.85, 0.45); S["roar"] = verb(y, 0.9, 0.28)
y = blank(1.2); place(y, thud(60, 20, 0.9) * 1.4, 0); place(y, filt(noise(1.0), "lp", 500) * env(1.0, 0.005, 0.4), 0, 1.0); place(y, burst(0.25, 200, 2500, 0.001, 0.07) * 0.6, 0); S["boss_slam"] = verb(y, 0.8, 0.25)
y = blank(0.5); [place(y, sweep(1300, 1300, 0.12, "square", "lin") * env(0.12, 0.003, 0.09) * 0.35, i * 0.17) for i in range(2)]; S["warn"] = y
# ---------------------------------------------------------------- flow
y = blank(1.0); place(y, whoosh(0.4, 400, 2200, 0.5), 0); place(y, brass(60, 0.5) * 0.5, 0.3); place(y, brass(67, 0.5) * 0.4, 0.3); place(y, thud(120, 50, 0.3) * 0.6, 0.3); S["round"] = verb(y, 0.6, 0.2)
S["round_clear"] = verb(arp([67, 72, 76, 79, 84], 0.08, 0.32, "synth", 0.45), 0.5, 0.2)
y = blank(2.2); place(y, arp([60, 64, 67, 72, 76, 79], 0.08, 0.3), 0); [place(y, brass(m, 1.0, 3200) * 0.38, 0.55) for m in (72, 76, 79, 84)]; place(y, thud(110, 45, 0.5) * 0.7, 0.55); S["stage_clear"] = verb(y, 0.9, 0.3)
y = blank(2.6); [place(y, brass(m, 0.35, 3000) * 0.4, i * 0.18) for i, m in enumerate([67, 72, 76])]; [place(y, brass(m, 1.4, 3400) * 0.36, 0.6) for m in (72, 79, 84, 88)]; place(y, thud(100, 40, 0.6) * 0.8, 0.6); place(y, filt(noise(1.2), "hp", 5000) * env(1.2, 0.01, 0.4) * 0.2, 0.6); S["victory"] = verb(y, 1.0, 0.32)
t = tt(1.5); y = sweep(150, 1600, 1.5, "tri") * adsr(1.5, 0.3, 0.4, 0.8, 0.3) * 0.3 * (0.7 + 0.3 * np.sin(2 * np.pi * 14 * t)); place(y, arp([79, 84, 88, 91, 96], 0.09, 0.4, "bell", 0.25), 0.5); S["portal"] = verb(y, 0.8, 0.35)
y = blank(1.0); place(y, sweep(150, 1100, 0.45, "saw") * adsr(0.45, 0.35, 0.1, 0.9, 0.05) * 0.2, 0); place(y, brass(64, 0.5) * 0.5, 0.42); place(y, brass(71, 0.5) * 0.4, 0.42); place(y, thud(130, 50, 0.25) * 0.6, 0.42); S["start"] = verb(y, 0.5, 0.2)
S["fail"] = verb(arp([64, 60, 57, 52], 0.12, 0.35, "synth", 0.45), 0.5, 0.2)
y = blank(2.2); place(y, brass(36, 1.8, 850) * 0.8, 0); place(y, brass(43, 1.8, 850) * 0.5, 0); place(y, sweep(50, 36, 2.0) * adsr(2.0, 0.2, 0.6, 0.8, 0.4) * 0.7, 0); place(y, thud(80, 26, 0.9), 0, 0.85); S["boss"] = verb(y, 1.0, 0.3)
y = blank(0.06); place(y, burst(0.02, 2000, 7000, 0.0005, 0.005), 0, 0.5); place(y, metal(2600, 0.04) * 0.2, 0); S["tap"] = y
S["open"] = whoosh(0.3, 450, 2600, 0.7)
y = blank(0.55); place(y, bell(mtof(91), 0.4) * 0.4, 0); place(y, bell(mtof(96), 0.4) * 0.4, 0.07); place(y, metal(3000, 0.12) * 0.15, 0); S["buy"] = y
S["upgrade"] = verb(arp([67, 72, 76, 79, 84, 88], 0.05, 0.22), 0.4, 0.2)
y = blank(0.4); place(y, metal(1500, 0.3) * 0.45, 0.02); place(y, whoosh(0.2, 800, 2600, 0.4), 0); S["equip"] = y
S["whoosh"] = whoosh(0.32, 280, 1900, 0.8)
S["combo"] = arp([79, 84, 88, 91], 0.035, 0.18, "synth", 0.4)

src = open(os.path.join(HERE, "..", "src", "blade", "sound.ts"), encoding="utf-8").read()
arr = src[src.index("export const BLADE_SFX = ["): src.index("] as const;")]
import re
names = re.findall(r'"([a-z_]+)"', arr)
missing = [n for n in names if n not in S]
assert not missing, missing
for n in names: write(n, S[n])
print("done:", len(names), "sounds")
