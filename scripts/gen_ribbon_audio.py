"""Ribbon Rush sound effects, synthesised from scratch (numpy + scipy; no samples, all original): the start lights and
the GO horn, checkpoint chimes, the finish fanfare, medal bells and new records; boost pads, nitro, jumps and landings,
loops, wall scrapes, tyre squeals, crashes, falls and the respawn warp; every pickup and power-up; every roof gun (pulse
blaster, twin repeater, scatter cannon, rail lance, seeker darts, arc zapper, frost ray, plasma cannon) with hits and
blasts; drones, turrets, mines, laser gates, pop-up blocks, missiles and alarms; every bomb (spike mine, oil slick, EMP,
cluster, shock ring, the air strike's jets and falling whistles); the four bosses (tank cannon, gunship rotor, walker
stomp, mech laser); the heat, stage and world fanfares, the crowd and the menu sounds. The engine, the wind and the
tyre roar are made live in the game (src/ribbon/game.ts); the music is played live too (src/ribbon/music.ts).

The big sounds are stereo: a centred dry hit with a different reverb tail in each ear, so they open up wide like a
surround mix; jets and passes sweep from one ear to the other. The game pans every sound by where it happens.

usage: python scripts/gen_ribbon_audio.py [out-dir] [names...]   (default: public/audio/arcade)
  Files: sfx_ribbon_<name>.mp3. Needs ffmpeg on PATH or the imageio-ffmpeg package.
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
RNG = np.random.default_rng(20261217)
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


def osc(f, kind="sine"):
    ph = 2 * np.pi * np.cumsum(f) / SR
    if kind == "saw": return 2 * ((ph / (2 * np.pi)) % 1) - 1
    if kind == "square": return np.sign(np.sin(ph))
    if kind == "tri": return 2 * np.abs(2 * ((ph / (2 * np.pi)) % 1) - 1) - 1
    if kind == "pulse": return np.where((ph / (2 * np.pi)) % 1 < 0.22, 1.0, -0.3)
    return np.sin(ph)


def tone(f, d, kind="sine"): return osc(np.full(n_(d), float(f)), kind)


def sweep(f0, f1, d, kind="sine", curve="exp"):
    t = tt(d)
    f = f0 * (f1 / f0) ** (t / d) if curve == "exp" else f0 + (f1 - f0) * (t / d)
    return osc(f, kind)


def filt(y, kind, f, order=2):
    if kind == "bp":
        lo, hi = f
        sos = butter(order, [max(20, lo), min(SR / 2 - 100, hi)], btype="band", fs=SR, output="sos")
    else:
        sos = butter(order, min(SR / 2 - 100, max(20, f)), btype="low" if kind == "lp" else "high", fs=SR, output="sos")
    return sosfilt(sos, y)


def mix(*parts):
    y = np.zeros(max(len(p) for p in parts))
    for p in parts: y[: len(p)] += p
    return y


def place(y, x, at, g=1.0):
    o = int(at * SR)
    if o >= len(y): return y
    k = min(len(x), len(y) - o)
    y[o:o + k] += x[:k] * g
    return y


def bell(f, d, bright=1.0):
    t = tt(d)
    parts = [(1, 1, d * 0.6), (2.76, 0.5 * bright, d * 0.25), (5.4, 0.3 * bright, d * 0.12), (8.9, 0.15 * bright, d * 0.06)]
    return sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / dec) for r, a, dec in parts)


def marimba(f, d):
    t = tt(d)
    return (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * f * 3.93 * t) * np.exp(-t / 0.04) + 0.15 * np.sin(2 * np.pi * f * 9.2 * t) * np.exp(-t / 0.015)) * np.exp(-t / (d * 0.35)) * np.minimum(1, t / 0.002)


def metal(f, d):
    t = tt(d)
    return sum(a * np.sin(2 * np.pi * f * r * t + RNG.random() * 6) * np.exp(-t / (d * k)) for r, a, k in ((1, 1, 0.5), (1.52, 0.7, 0.35), (2.17, 0.5, 0.25), (2.9, 0.4, 0.18), (3.83, 0.3, 0.12)))


def wood(f, d=0.12):
    t = tt(d)
    return (np.sin(2 * np.pi * f * t) * 0.8 + np.sin(2 * np.pi * f * 2.3 * t) * 0.3) * np.exp(-t / 0.025) + burst(d, 1500, 5000, 0.0005, 0.004) * 0.3


def brass(m, d, bright=2600):
    f = mtof(m)
    y = sweep(f * 0.98, f, d, "saw", "lin") * 0.55 + sweep(f * 1.007, f * 1.007, d, "saw", "lin") * 0.45
    return filt(y, "lp", bright) * adsr(d, 0.03, 0.2, 0.7, 0.12)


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


def ir(size, bright=6000):
    r = noise(size) * np.exp(-tt(size) / (size * 0.28))
    r = filt(r, "lp", bright)
    return r / (np.sqrt(np.sum(r ** 2)) + 1e-9)


def verb(y, size=0.6, wet=0.25):
    w = fftconvolve(y, ir(size))[: len(y) + n_(size)]
    dry = np.concatenate([y, np.zeros(len(w) - len(y))])
    return dry * (1 - wet) + w * wet


def wide(y, size=0.9, wet=0.32):
    """stereo: the dry hit in the middle, a different reverb tail in each ear"""
    wl = fftconvolve(y, ir(size, 5000))[: len(y) + n_(size)]
    wr = fftconvolve(y, ir(size, 6600))[: len(y) + n_(size)]
    dry = np.concatenate([y, np.zeros(len(wl) - len(y))])
    return np.stack([dry * (1 - wet) + wl * wet, dry * (1 - wet) + wr * wet])


def finish(y, peak=0.9, fade=0.01):
    y = np.array(y, dtype=np.float64)
    nf = n_(fade)
    if y.shape[-1] > nf: y[..., -nf:] *= np.linspace(1, 0, nf)
    y[..., : n_(0.0005)] *= np.linspace(0, 1, n_(0.0005))
    return y / (np.max(np.abs(y)) + 1e-9) * peak


def write(name, y, peak=0.9):
    y = finish(y, peak)
    ch = 2 if y.ndim == 2 else 1
    pcm = ((y.T if ch == 2 else y) * 32767).astype(np.int16)
    os.makedirs(OUT, exist_ok=True)
    tmp = os.path.join(tempfile.gettempdir(), f"ribbon_{name}.wav")
    with wave.open(tmp, "wb") as w:
        w.setnchannels(ch); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    dst = os.path.join(OUT, f"sfx_ribbon_{name}.mp3")
    subprocess.run([ffmpeg(), "-y", "-hide_banner", "-loglevel", "error", "-i", tmp, "-codec:a", "libmp3lame", "-b:a", "128k" if ch == 2 else "96k", "-ac", str(ch), dst], check=True)
    os.remove(tmp)
    print("sfx", name, "stereo" if ch == 2 else "mono", round(y.shape[-1] / SR, 2), "s", flush=True)


def arp(ms, step, d, kind="marimba", g=0.45):
    y = blank(step * len(ms) + d)
    for i, m in enumerate(ms):
        v = marimba(mtof(m), d) if kind == "marimba" else bell(mtof(m), d, 1.2) if kind == "bell" else brass(m, d, 3000)
        place(y, v * g, i * step)
    return y


# ---------------------------------------------------------------- a small formant voice (riders, rascals, animals)
VOWELS = {  # formants (Hz) and gains: bright, cartoon-sized voices
    "a": ((900, 1300, 2900), (1.0, 0.55, 0.25)), "e": ((520, 2100, 2900), (1.0, 0.5, 0.3)), "i": ((330, 2600, 3300), (1.0, 0.45, 0.3)),
    "o": ((560, 900, 2700), (1.0, 0.6, 0.18)), "u": ((360, 780, 2500), (1.0, 0.4, 0.12)), "m": ((260, 1400, 2600), (1.0, 0.08, 0.04)),
    "ae": ((780, 1800, 2800), (1.0, 0.55, 0.28)),
}


def voice(f0, vowels, d, breath=0.06, vib=5.5, depth=0.025, scale=1.0, src="saw"):
    """f0: (start, peak, end) pitch curve in Hz; vowels: a list of vowel names glided across the sound"""
    t = tt(d)
    s, p, e = f0
    k = t / d
    f = np.where(k < 0.3, s + (p - s) * (k / 0.3), p + (e - p) * ((k - 0.3) / 0.7)) * (1 + depth * np.sin(2 * np.pi * vib * t))
    x = osc(f, src) * 0.8 + osc(f * 2, "sine") * 0.15 + noise(d) * breath
    steps, out = 16, np.zeros(n_(d))
    win = np.zeros(n_(d))
    seg = len(out) / steps
    for i in range(steps + 1):
        pos = i / steps * (len(vowels) - 1)
        a, b = vowels[int(np.floor(pos))], vowels[min(len(vowels) - 1, int(np.floor(pos)) + 1)]
        fr = pos - np.floor(pos)
        fa, ga = VOWELS[a]; fb, gb = VOWELS[b]
        y = sum(filt(x, "bp", ((fa[j] * (1 - fr) + fb[j] * fr) * scale * 0.86, (fa[j] * (1 - fr) + fb[j] * fr) * scale * 1.14), 2) * (ga[j] * (1 - fr) + gb[j] * fr) for j in range(3))
        c = i * seg
        w = np.clip(1 - np.abs(np.arange(len(out)) - c) / seg, 0, 1)
        out += y * w; win += w
    return out / np.maximum(win, 1e-6)


def crowd(d, n=9, base=260):
    y = blank(d)
    for i in range(n):
        p = base * (0.75 + RNG.random() * 0.9)
        dd = d * (0.55 + RNG.random() * 0.4)
        v = voice((p * 0.9, p * 1.25, p * 1.05), ["e", "a", "ae"] if i % 2 else ["o", "a", "e"], dd, 0.12, 6 + RNG.random() * 3, 0.03, 1.0 + RNG.random() * 0.2)
        place(y, v * adsr(dd, 0.06, 0.3, 0.7, 0.2) * (0.5 + RNG.random() * 0.5), RNG.random() * d * 0.25)
    return y


# ---------------------------------------------------------------- vehicle parts
def engine(d, f0, f1, cyl=4, kind="saw"):
    t = tt(d)
    f = f0 + (f1 - f0) * (t / d)
    y = osc(f, kind) * 0.5 + osc(f * 0.5, "sine") * 0.35
    y *= 0.65 + 0.35 * np.sign(np.sin(2 * np.pi * np.cumsum(f / cyl) / SR))
    return filt(y, "lp", 1200)


def crunch(d, n=8, f=480):
    y = blank(d)
    place(y, thud(150, 45, d * 0.6) * 0.9, 0)
    place(y, metal(f, d * 0.8) * 0.45, 0.005)
    for i in range(n): place(y, burst(0.05, 900, 7000, 0.0005, 0.015) * (0.6 - i * 0.04), RNG.random() * d * 0.5)
    for i in range(4): place(y, burst(0.02, 3000, 9000, 0.0003, 0.005) * 0.35, 0.05 + RNG.random() * d * 0.6)  # glass tinkles
    return y


def explosion(d, low=70, bright=2600):
    y = blank(d)
    place(y, thud(low * 1.8, low * 0.5, d * 0.6), 0, 1.2)
    place(y, filt(noise(d), "lp", bright) * env(d, 0.002, d * 0.3), 0, 1.0)
    place(y, filt(noise(d), "lp", 380) * env(d, 0.01, d * 0.5), 0.02, 0.8)
    for _ in range(7): place(y, burst(0.05, 1500, 7000, 0.001, 0.02) * 0.3, 0.05 + RNG.random() * d * 0.4)
    return y


def spring(d=0.35, f=95):
    t = tt(d)
    return np.sin(2 * np.pi * (f + 40 * np.sin(2 * np.pi * 11 * t)) * t) * np.exp(-t / (d * 0.3))


def slide(f0, f1, d, g=0.4):
    """a slide whistle"""
    return sweep(f0, f1, d, "sine") * (1 + 0.04 * np.sin(2 * np.pi * 7 * tt(d))) * adsr(d, 0.02, 0.2, 0.8, 0.06) * g


def pan_sweep(y, a=-1.0, b=1.0):
    k = np.linspace(a, b, len(y))
    l = np.sqrt(np.clip((1 - k) / 2, 0, 1)); r = np.sqrt(np.clip((1 + k) / 2, 0, 1))
    return np.stack([y * l, y * r])



S = {}


def zap(f0, f1, d, kind="saw", g=0.5):
    """a laser pew: a fast falling sweep with a bright click"""
    y = sweep(f0, f1, d, kind) * env(d, 0.001, d * 0.4) * g
    return mix(filt(y, "lp", 7000), burst(0.012, 3000, 10000, 0.0003, 0.003) * 0.3)


def beep(m, d, kind="square", g=0.4):
    return filt(tone(mtof(m), d, kind), "lp", 4000) * adsr(d, 0.004, 0.08, 0.8, 0.03) * g


def roar(d, f0, f1, g=1.0):
    """a jet / nitro roar: low noise with a rising (or falling) band"""
    t = tt(d)
    y = filt(noise(d), "lp", 900) * 0.7 + whoosh(d, f0, f1, 0.8)
    return y * adsr(d, 0.04, 0.3, 0.8, d * 0.3) * g


def shimmer(d, base=88, n=10, g=0.22):
    y = blank(d + 0.5)
    for i in range(n): place(y, bell(mtof(base + (i * 5) % 14), 0.45, 1.4) * g * (1 - i / (n + 2)), i * d / n)
    return y


# ---------------------------------------------------------------- the race: lights, checkpoints, the finish
S["light"] = verb(mix(beep(69, 0.32, "square", 0.45), beep(81, 0.32, "sine", 0.2)), 0.35, 0.15)
y = blank(1.4); place(y, mix(beep(81, 0.7, "square", 0.45), beep(93, 0.7, "sine", 0.25)), 0)
place(y, roar(1.1, 300, 2400, 0.5), 0.05); place(y, thud(120, 50, 0.3) * 0.6, 0)
S["go"] = wide(y, 0.8, 0.28)
y = blank(0.7); place(y, bell(mtof(84), 0.5, 1.2) * 0.5, 0); place(y, bell(mtof(91), 0.5, 1.2) * 0.45, 0.07); place(y, whoosh(0.25, 800, 4000, 0.25), 0)
S["checkpoint"] = verb(y, 0.4, 0.2)
y = blank(0.6); place(y, bell(mtof(91), 0.4, 1.4) * 0.45, 0); place(y, bell(mtof(96), 0.45, 1.4) * 0.45, 0.06); place(y, bell(mtof(100), 0.45, 1.4) * 0.3, 0.12)
S["split_good"] = verb(y, 0.4, 0.2)
y = blank(3.2); place(y, arp([67, 72, 76, 79, 84], 0.07, 0.4, "marimba", 0.45), 0)
[place(y, brass(m, 1.5, 3200) * 0.34, 0.38) for m in (72, 76, 79, 84)]; place(y, thud(110, 45, 0.5) * 0.8, 0.38)
place(y, crowd(2.2, 12, 300) * 0.55, 0.4); place(y, shimmer(1.0, 91, 12, 0.14), 0.5)
S["finish"] = wide(y, 1.1, 0.3)
S["medal_bronze"] = verb(arp([67, 71, 74, 79], 0.08, 0.5, "bell", 0.42), 0.6, 0.25)
S["medal_silver"] = verb(arp([69, 73, 76, 81, 85], 0.07, 0.55, "bell", 0.42), 0.6, 0.27)
y = arp([72, 76, 79, 84, 88, 91], 0.065, 0.6, "bell", 0.42); place(y, shimmer(0.8, 96, 10, 0.12), 0.3)
S["medal_gold"] = verb(y, 0.7, 0.3)
y = blank(1.6); place(y, shimmer(0.9, 89, 14, 0.2), 0); [place(y, brass(m, 0.8, 3600) * 0.25, 0.25) for m in (76, 81, 85)]
S["record"] = wide(y, 0.9, 0.3)
t = tt(0.7); y = filt(noise(0.7), "bp", (500, 3000)) * np.exp(-((t - 0.3) / 0.12) ** 2) + engine(0.7, 160, 90, 4) * np.exp(-((t - 0.3) / 0.15) ** 2) * 0.6
S["pass"] = pan_sweep(y, -0.8, 0.8)

# ---------------------------------------------------------------- the car: boost, nitro, air, scrapes and crashes
y = blank(0.8); place(y, sweep(180, 1400, 0.45, "saw") * env(0.45, 0.005, 0.25) * 0.35, 0); place(y, whoosh(0.6, 500, 4000, 0.7), 0)
place(y, arp([79, 86], 0.05, 0.2, "bell", 0.2), 0.05)
S["boost"] = verb(filt(y, "lp", 8000), 0.4, 0.18)
y = blank(1.4); place(y, burst(0.08, 200, 4000, 0.001, 0.03) * 0.8, 0); place(y, roar(1.3, 200, 1800, 0.9), 0.02)
place(y, sweep(60, 140, 1.2, "saw") * adsr(1.2, 0.05, 0.4, 0.6, 0.3) * 0.3, 0)
S["nitro"] = wide(filt(y, "lp", 6000), 0.6, 0.22)
S["jump"] = whoosh(0.5, 300, 2600, 0.8)
y = blank(0.5); place(y, thud(130, 45, 0.3) * 0.9, 0); place(y, burst(0.12, 300, 2500, 0.001, 0.04) * 0.4, 0); place(y, spring(0.3, 110) * 0.25, 0.01)
S["land"] = y
y = blank(1.2); place(y, thud(110, 28, 0.8) * 1.3, 0); place(y, crunch(0.6, 6, 300) * 0.6, 0); place(y, burst(0.3, 150, 1500, 0.002, 0.1) * 0.6, 0)
S["land_big"] = wide(y, 0.9, 0.25)
t = tt(0.8); y = filt(noise(0.8), "bp", (1800, 6000)) * (0.6 + 0.4 * np.sin(2 * np.pi * 23 * t)) + metal(900, 0.8) * 0.3
S["scrape"] = y * adsr(0.8, 0.01, 0.3, 0.8, 0.2)
y = blank(0.35); place(y, thud(160, 60, 0.25), 0); place(y, burst(0.08, 400, 3000, 0.001, 0.025) * 0.5, 0); S["bump"] = y
t = tt(0.7); f = 1050 + 120 * np.sin(2 * np.pi * 9 * t) + 60 * RNG.standard_normal(len(t)).cumsum() / 300
y = filt(osc(f, "saw"), "bp", (700, 3200)) * 0.4 + filt(noise(0.7), "bp", (1500, 5000)) * 0.25
S["skid"] = y * adsr(0.7, 0.02, 0.2, 0.8, 0.2)
y = blank(1.3); place(y, crunch(0.9, 12, 380), 0); place(y, metal(240, 0.9) * 0.4, 0.02); place(y, thud(90, 30, 0.6) * 0.8, 0)
S["crash"] = wide(y, 0.9, 0.25)
y = blank(1.6); place(y, slide(1400, 180, 1.3, 0.45), 0); place(y, whoosh(1.4, 3000, 300, 0.5), 0)
S["fall"] = verb(y, 0.8, 0.3)
y = blank(1.2); place(y, sweep(200, 2400, 0.6, "tri") * adsr(0.6, 0.02, 0.3, 0.6, 0.2) * 0.3, 0); place(y, shimmer(0.6, 84, 8, 0.2), 0.15)
place(y, whoosh(0.5, 400, 3600, 0.5), 0.05)
S["respawn"] = verb(y, 0.7, 0.3)
y = blank(1.6); place(y, sweep(120, 900, 1.4, "saw") * adsr(1.4, 0.1, 0.5, 0.7, 0.3) * 0.25, 0); place(y, whoosh(1.5, 300, 3000, 0.7), 0)
place(y, arp([72, 79, 84, 91], 0.25, 0.4, "bell", 0.18), 0.2)
S["loop"] = wide(filt(y, "lp", 7000), 0.8, 0.25)

# ---------------------------------------------------------------- pickups and power-ups
y = blank(0.3); place(y, bell(mtof(93), 0.22, 1.3) * 0.45, 0); place(y, bell(mtof(100), 0.22, 1.3) * 0.35, 0.045); S["coin"] = y
S["heart"] = verb(arp([72, 76, 79, 84, 88, 91], 0.06, 0.45, "bell", 0.45), 0.5, 0.25)
y = arp([62, 66, 69, 74, 78, 81, 86], 0.04, 0.16); place(y, whoosh(0.3, 600, 3200, 0.35), 0); S["power"] = y
t = tt(1.0); y = sum(tone(mtof(m), 1.0) * (1 + 0.004 * np.sin(2 * np.pi * 5 * t)) * 0.2 for m in (74, 81, 86, 93)) * adsr(1.0, 0.08, 0.3, 0.6, 0.3)
place(y, sweep(400, 2400, 0.4, "tri") * env(0.4, 0.05, 0.15) * 0.2, 0); S["shield"] = verb(y, 0.6, 0.3)
t = tt(0.9); y = osc(220 * (1 + 2.5 * (t / 0.9)) * (1 + 0.02 * np.sin(2 * np.pi * 30 * t)), "tri") * adsr(0.9, 0.05, 0.3, 0.7, 0.2) * 0.4
S["magnet"] = verb(y + filt(noise(0.9), "bp", (800, 3000)) * adsr(0.9, 0.2, 0.3, 0.3, 0.2) * 0.1, 0.4, 0.2)
y = blank(1.2); place(y, sweep(800, 90, 1.0, "saw") * adsr(1.0, 0.02, 0.4, 0.8, 0.2) * 0.25, 0); place(y, whoosh(1.0, 2400, 300, 0.6), 0); S["slowmo"] = verb(filt(y, "lp", 3000), 0.8, 0.3)
t = tt(1.0); y = sum(osc(mtof(m) * (1 + 0.01 * np.sin(2 * np.pi * 3 * t + i)), "sine") * 0.2 for i, m in enumerate((72, 79, 83))) * adsr(1.0, 0.2, 0.3, 0.6, 0.4)
S["ghost"] = verb(y + whoosh(1.0, 1200, 400, 0.25), 0.9, 0.4)
y = blank(0.8); [place(y, bell(mtof(91 + (i % 3) * 3), 0.25, 1.2) * 0.28, i * 0.05) for i in range(10)]; S["double"] = y
y = blank(1.0); place(y, sweep(100, 600, 0.6, "square") * adsr(0.6, 0.02, 0.3, 0.6, 0.2) * 0.18, 0); [place(y, zap(2200, 900, 0.06, "square", 0.3), 0.3 + i * 0.07) for i in range(6)]
S["overdrive"] = verb(filt(y, "lp", 7000), 0.5, 0.2)
y = blank(0.9); [place(y, metal(1200 + i * 200, 0.12) * 0.25, i * 0.09) for i in range(4)]; place(y, arp([76, 81, 88], 0.06, 0.3, "bell", 0.3), 0.4); S["repair"] = y
y = blank(0.6); place(y, metal(700, 0.15) * 0.4, 0); place(y, wood(900, 0.08) * 0.5, 0.08); place(y, metal(1100, 0.12) * 0.35, 0.16); S["ammo"] = y
y = blank(0.7); place(y, wood(300, 0.15) * 0.9, 0); place(y, thud(170, 70, 0.2) * 0.6, 0); [place(y, burst(0.04, 800, 5000, 0.0005, 0.012) * 0.4, 0.02 + RNG.random() * 0.15) for _ in range(6)]
place(y, arp([74, 79, 86], 0.05, 0.25, "bell", 0.3), 0.14); S["crate"] = y

# ---------------------------------------------------------------- roof guns, hits and blasts
S["blaster"] = zap(1800, 420, 0.13, "square", 0.55)
S["twin"] = mix(zap(2400, 700, 0.08, "square", 0.45), np.concatenate([blank(0.04), zap(2200, 650, 0.08, "square", 0.35)]))
y = blank(0.4); place(y, burst(0.25, 300, 6000, 0.001, 0.06) * 1.1, 0); place(y, thud(160, 60, 0.2) * 0.8, 0); [place(y, burst(0.03, 2000, 9000, 0.0005, 0.008) * 0.3, 0.02 + i * 0.03) for i in range(5)]
S["scatter"] = y
y = blank(0.7); place(y, sweep(300, 3000, 0.18, "saw") * env(0.18, 0.15, 0.02) * 0.25, 0); place(y, burst(0.4, 200, 9000, 0.0008, 0.09) * 1.0, 0.18); place(y, sweep(5000, 200, 0.35, "sine") * env(0.35, 0.001, 0.1) * 0.4, 0.18)
S["rail"] = verb(y, 0.5, 0.18)
y = blank(0.5); place(y, burst(0.04, 800, 4000, 0.0005, 0.01) * 0.6, 0); place(y, whoosh(0.4, 600, 3000, 0.7), 0.02); place(y, sweep(900, 1500, 0.3, "tri") * env(0.3, 0.01, 0.12) * 0.2, 0.02)
S["homing"] = y
t = tt(0.3); y = filt(noise(0.3), "bp", (1500, 7000)) * (np.sin(2 * np.pi * 60 * t) > 0) * env(0.3, 0.002, 0.1) + sweep(1200, 300, 0.3, "square") * env(0.3, 0.002, 0.08) * 0.2
S["arc"] = y
t = tt(0.45); y = sum(osc(mtof(m) * (1 + 0.02 * np.sin(2 * np.pi * 17 * t)), "tri") for m in (96, 103)) * env(0.45, 0.01, 0.15) * 0.25 + filt(noise(0.45), "hp", 6000) * env(0.45, 0.005, 0.12) * 0.3
S["frost"] = verb(y, 0.4, 0.2)
y = blank(0.6); place(y, sweep(500, 70, 0.4, "saw") * env(0.4, 0.002, 0.15) * 0.6, 0); place(y, filt(noise(0.3), "lp", 1500) * env(0.3, 0.002, 0.08) * 0.6, 0); place(y, sweep(2000, 400, 0.1, "square") * env(0.1, 0.001, 0.03) * 0.3, 0)
S["plasma"] = verb(y, 0.5, 0.2)
y = blank(0.18); place(y, burst(0.1, 1000, 6000, 0.0005, 0.02) * 0.8, 0); place(y, thud(300, 120, 0.08) * 0.5, 0); S["hit"] = y
y = blank(0.4); place(y, metal(800, 0.3) * 0.6, 0); place(y, burst(0.05, 2000, 8000, 0.0005, 0.01) * 0.5, 0); S["hit_metal"] = y
S["boom"] = wide(explosion(1.2, 70, 2600), 0.9, 0.25)
y = explosion(2.4, 50, 2000); place(y, explosion(1.6, 60, 3000) * 0.6, 0.18); place(y, filt(noise(2.0), "lp", 200) * env(2.0, 0.02, 0.8) * 0.8, 0.05)
S["boom_big"] = wide(y, 1.4, 0.32)
y = blank(0.5); place(y, sweep(1600, 600, 0.3, "tri") * env(0.3, 0.002, 0.1) * 0.4, 0); place(y, bell(mtof(88), 0.4, 1.4) * 0.25, 0); place(y, burst(0.06, 2000, 8000, 0.0005, 0.015) * 0.4, 0)
S["shield_hit"] = verb(y, 0.4, 0.2)

# ---------------------------------------------------------------- drones, turrets, mines, gates, blocks
t = tt(1.2); f = 170 + 12 * np.sin(2 * np.pi * 3 * t); y = osc(f, "saw") * 0.4 + osc(f * 2.01, "square") * 0.15
S["drone"] = filt(y * (0.8 + 0.2 * np.sin(2 * np.pi * 45 * t)), "bp", (150, 2400)) * adsr(1.2, 0.15, 0.4, 0.8, 0.3)
S["zap_enemy"] = mix(zap(900, 260, 0.2, "saw", 0.5), filt(noise(0.2), "bp", (400, 2000)) * env(0.2, 0.002, 0.05) * 0.3)
y = blank(0.6); place(y, thud(220, 70, 0.3) * 0.9, 0); place(y, burst(0.2, 200, 3000, 0.001, 0.05) * 0.8, 0); place(y, metal(300, 0.3) * 0.2, 0.02)
S["turret"] = verb(y, 0.5, 0.2)
y = blank(1.0); [place(y, beep(88, 0.06, "square", 0.35), i * 0.12) for i in range(3)]; place(y, explosion(0.6, 90, 3000) * 0.9, 0.38)
S["mine"] = y
t = tt(0.9); y = osc(110 + 4 * np.sin(2 * np.pi * 7 * t), "saw") * 0.3 + filt(noise(0.9), "bp", (2000, 6000)) * (0.5 + 0.5 * np.sin(2 * np.pi * 31 * t)) * 0.2
S["laser_gate"] = filt(y, "lp", 6000) * adsr(0.9, 0.05, 0.3, 0.8, 0.2)
y = blank(0.8); place(y, thud(90, 35, 0.5) * 1.1, 0); place(y, burst(0.25, 150, 1800, 0.001, 0.08) * 0.7, 0); place(y, wood(160, 0.2) * 0.5, 0)
S["block"] = verb(y, 0.6, 0.2)
y = blank(1.1); place(y, burst(0.1, 300, 5000, 0.001, 0.03) * 0.7, 0); place(y, roar(1.0, 400, 2600, 0.6), 0.02)
S["missile"] = pan_sweep(y, -0.4, 0.4)
y = blank(1.2)
for i in range(3): place(y, sweep(700, 1100, 0.2, "square") * adsr(0.2, 0.01, 0.1, 0.8, 0.03) * 0.3, i * 0.4); place(y, sweep(1100, 700, 0.2, "square") * adsr(0.2, 0.01, 0.1, 0.8, 0.03) * 0.3, i * 0.4 + 0.2)
S["alarm"] = filt(y, "lp", 4000)

# ---------------------------------------------------------------- bombs
y = blank(0.6); [place(y, metal(1500 + i * 300, 0.18) * 0.35, i * 0.07) for i in range(3)]; place(y, thud(200, 90, 0.12) * 0.4, 0); S["spike"] = y
y = blank(0.8); place(y, filt(noise(0.5), "lp", 900) * env(0.5, 0.005, 0.15) * 0.8, 0); [place(y, sweep(500, 200, 0.12, "sine") * env(0.12, 0.002, 0.05) * 0.35, 0.05 + i * 0.09) for i in range(4)]
S["oil"] = y
y = blank(1.4); place(y, sweep(3000, 80, 0.9, "square") * env(0.9, 0.002, 0.4) * 0.3, 0); place(y, thud(140, 40, 0.6) * 0.8, 0)
t = tt(1.2); place(y, filt(noise(1.2), "bp", (1500, 6000)) * (np.sin(2 * np.pi * 40 * t) > 0.3) * env(1.2, 0.01, 0.35) * 0.4, 0.05)
S["emp"] = wide(y, 0.9, 0.3)
y = blank(1.6); place(y, whoosh(0.4, 600, 2000, 0.5), 0)
for i in range(7): place(y, explosion(0.5, 90 + RNG.random() * 40, 3000) * (0.5 + RNG.random() * 0.3), 0.35 + i * 0.1 + RNG.random() * 0.04)
S["cluster"] = wide(y, 1.0, 0.28)
y = blank(1.6); place(y, thud(90, 22, 1.0) * 1.5, 0); place(y, sweep(240, 50, 0.9, "sine") * env(0.9, 0.002, 0.4) * 0.8, 0); place(y, whoosh(1.0, 3000, 300, 0.6), 0); place(y, filt(noise(1.2), "lp", 500) * env(1.2, 0.003, 0.35) * 0.6, 0)
S["shock"] = wide(y, 1.1, 0.3)
y = roar(2.6, 250, 1600, 1.0); t = tt(2.6); y = y * np.exp(-((t - 1.2) / 0.7) ** 2) * 1.4 + filt(noise(2.6), "lp", 300) * np.exp(-((t - 1.2) / 0.9) ** 2) * 0.6
S["jet"] = pan_sweep(y, -1.0, 1.0)
S["whistle"] = slide(2400, 500, 1.1, 0.4)

# ---------------------------------------------------------------- bosses
y = blank(3.0); place(y, brass(33, 2.4, 800) * 0.9, 0); place(y, brass(39, 2.4, 800) * 0.6, 0); place(y, brass(46, 1.8, 1100) * 0.35, 0.5)
[place(y, thud(80, 24, 0.9), at, g) for at, g in ((0, 0.95), (0.85, 0.8), (1.5, 0.7))]; place(y, S["alarm"] * 0.35, 1.8)
S["boss"] = wide(y, 1.2, 0.32)
y = blank(0.4); place(y, metal(320, 0.35) * 0.7, 0); place(y, thud(140, 60, 0.2) * 0.6, 0); place(y, burst(0.08, 800, 5000, 0.001, 0.02) * 0.4, 0); S["boss_hit"] = y
y = blank(4.0); place(y, explosion(2.6, 45, 2200), 0); place(y, explosion(1.8, 60, 2600) * 0.7, 0.4); place(y, explosion(1.4, 70, 3000) * 0.6, 0.9)
[place(y, brass(m, 1.6, 3200) * 0.3, 1.6) for m in (72, 76, 79, 84)]; place(y, crowd(1.8, 10, 300) * 0.4, 1.7)
S["boss_down"] = wide(y, 1.4, 0.32)
y = blank(1.0); place(y, thud(70, 22, 0.8) * 1.5, 0); place(y, burst(0.3, 100, 1500, 0.002, 0.1) * 0.7, 0); place(y, metal(140, 0.5) * 0.3, 0.02)
S["stomp"] = wide(y, 1.0, 0.3)
y = blank(1.4); place(y, thud(150, 35, 0.8) * 1.4, 0); place(y, burst(0.4, 150, 4000, 0.001, 0.1) * 1.0, 0); place(y, filt(noise(1.0), "lp", 400) * env(1.0, 0.005, 0.35) * 0.6, 0.02)
S["cannon"] = wide(y, 1.0, 0.3)
t = tt(1.6); chop = (np.sin(2 * np.pi * 13 * t) > 0.6).astype(float)
y = filt(noise(1.6), "lp", 700) * (0.3 + 0.7 * chop) + osc(np.full(len(t), 60.0), "saw") * 0.15
S["rotor"] = filt(y, "lp", 1500) * adsr(1.6, 0.2, 0.5, 0.9, 0.3)
y = blank(1.8); place(y, sweep(120, 1200, 0.8, "saw") * adsr(0.8, 0.05, 0.3, 0.8, 0.05) * 0.25, 0)
t = tt(0.9); place(y, (osc(np.full(len(t), 180.0), "saw") * 0.3 + filt(noise(0.9), "bp", (1000, 7000)) * 0.4) * adsr(0.9, 0.01, 0.3, 0.9, 0.2), 0.8)
S["laser_big"] = wide(filt(y, "lp", 8000), 0.8, 0.25)

# ---------------------------------------------------------------- heats, stages, worlds, crowd and menus
y = blank(1.4); place(y, whoosh(0.4, 400, 2600, 0.45), 0); place(y, arp([67, 72, 76, 79, 84], 0.06, 0.4, "marimba", 0.42), 0.32); place(y, thud(120, 55, 0.3) * 0.5, 0.32)
place(y, brass(72, 0.6, 3400) * 0.22, 0.6); S["heat_start"] = verb(y, 0.5, 0.2)
y = blank(1.6); place(y, arp([72, 76, 79, 84, 88, 91], 0.07, 0.45, "marimba", 0.5), 0); place(y, shimmer(0.6, 93, 8, 0.12), 0.35)
S["heat_clear"] = wide(y, 0.8, 0.26)
y = blank(3.4); place(y, arp([60, 64, 67, 72, 76, 79], 0.08, 0.35), 0)
[place(y, brass(m, 1.6, 3000) * 0.36, 0.55) for m in (72, 76, 79, 84)]; place(y, thud(110, 45, 0.5) * 0.8, 0.55)
[place(y, bell(mtof(96 + k * 2), 0.5, 1.3) * 0.12, 0.6 + k * 0.08) for k in range(6)]; place(y, crowd(1.6, 12, 320) * 0.45, 0.7); place(y, roar(1.2, 300, 2400, 0.3), 1.6)
S["stage_clear"] = wide(y, 1.1, 0.3)
y = blank(2.0); place(y, whoosh(0.9, 300, 2600, 0.5), 0); place(y, arp([62, 69, 74, 78, 81, 86], 0.1, 0.6, "bell", 0.3), 0.3); place(y, brass(50, 1.4, 1400) * 0.3, 0.3)
S["world"] = wide(y, 1.0, 0.32)
S["eliminated"] = verb(arp([67, 63, 60, 55], 0.12, 0.4, "brass", 0.4), 0.5, 0.2)
y = blank(1.2); place(y, sweep(500, 120, 0.9, "saw") * adsr(0.9, 0.01, 0.4, 0.7, 0.2) * 0.3, 0); place(y, beep(57, 0.4, "square", 0.25), 0.5)
S["out"] = verb(filt(y, "lp", 3000), 0.5, 0.2)
y = blank(0.9); [place(y, mix(marimba(mtof(86), 0.18) * 0.5, tone(mtof(86), 0.12, "square") * env(0.12, 0.003, 0.05) * 0.15), i * 0.18) for i in range(3)]; S["warn"] = y
y = blank(0.1); place(y, wood(1800, 0.05) * 0.6, 0); S["tick"] = y
y = blank(0.4); [place(y, marimba(mtof(m), 0.15) * 0.35, i * 0.045) for i, m in enumerate((84, 88, 91, 96))]; S["combo"] = y
y = blank(1.2); place(y, whoosh(0.5, 500, 3400, 0.5), 0); place(y, arp([79, 83, 86, 91], 0.05, 0.3, "bell", 0.3), 0.12); place(y, crowd(0.9, 6, 340) * 0.3, 0.2)
S["stunt"] = verb(y, 0.6, 0.25)
y = crowd(2.4, 16, 290); t = tt(2.4); y = y[: len(t)] + filt(noise(2.4), "bp", (400, 2500)) * adsr(2.4, 0.3, 0.6, 0.6, 0.8) * 0.15
S["crowd"] = wide(y, 1.2, 0.35)
y = blank(1.4); place(y, engine(0.8, 40, 120, 6) * adsr(0.8, 0.05, 0.3, 0.9, 0.2) * 0.5, 0); place(y, roar(0.7, 300, 2600, 0.4), 0.5)
place(y, arp([67, 71, 74, 79], 0.05, 0.35, "marimba", 0.4), 0.7); S["start"] = verb(y, 0.5, 0.2)
y = blank(0.07); place(y, wood(1600, 0.05) * 0.6, 0); place(y, burst(0.015, 2000, 8000, 0.0005, 0.004) * 0.3, 0); S["tap"] = y
S["open"] = whoosh(0.3, 450, 2400, 0.7)
y = blank(0.8); [place(y, bell(mtof(88 + (i % 3) * 4), 0.25, 1.2) * 0.3, i * 0.05) for i in range(6)]; place(y, metal(900, 0.15) * 0.3, 0); S["buy"] = y
S["upgrade"] = verb(arp([67, 72, 76, 79, 84, 88], 0.05, 0.25), 0.4, 0.2)
y = blank(0.5); place(y, metal(420, 0.25) * 0.4, 0); place(y, burst(0.03, 1000, 6000, 0.0005, 0.008) * 0.6, 0); place(y, wood(900, 0.06) * 0.4, 0.1); S["equip"] = y
S["whoosh"] = whoosh(0.34, 280, 1800, 0.8)

src = open(os.path.join(HERE, "..", "src", "ribbon", "sound.ts"), encoding="utf-8").read()
arr = src[src.index("export const RIBBON_SFX = ["): src.index("] as const;")]
names = re.findall(r'"([a-z0-9_]+)"', arr)
missing = [n for n in names if n not in S]
assert not missing, missing
gear = open(os.path.join(HERE, "..", "src", "ribbon", "gear.ts"), encoding="utf-8").read()
gun_sfx = re.findall(r'sfx: "([a-z0-9_]+)"', gear)
assert gun_sfx and all(g in names for g in gun_sfx), gun_sfx
only = sys.argv[2:]  # optional: just these names
for n in names:
    if not only or n in only: write(n, S[n])
print("done:", len(names), "sounds")
