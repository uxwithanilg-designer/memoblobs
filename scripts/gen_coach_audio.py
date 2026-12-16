"""Cliffhanger Coach sound effects, synthesised from scratch (numpy + scipy; no samples, all original): the coach's two-
note horn, air brakes and the door hiss, bumps, rumble strips, crashes, guard-rail scrapes, jumps and landings, the stop
bell, the fare register and stars; the riders' voices (whoa, yelp, wee, yay, grumbles and a crowd cheer, made with a
small formant voice synth), their hops, splashes and bonks; every roof turret (pop blaster, bubble burst, pie lobber,
paint gatling, rocket pod, zap coil, snow cannon, star laser) with hits and splats; the Road Rascals' buzzing mopeds,
their cackle, hooks and goo; every bomb (banana peels, boom crate, glue puddle, firework rack, thunder drum, the air
drop's propeller plane and falling whistles); explosions, rock slides, gusts, thunder, cows and sheep; the boss, leg and
stage fanfares, and the menu sounds. The coach's engine hum and the wind are made live in the game (src/coach/game.ts);
the music is played live too (src/coach/music.ts).

The big sounds are stereo: a centred dry hit with a different reverb tail in each ear, so they open up wide like a
surround mix; the plane sweeps from one ear to the other. The game pans every sound by where it happens around the camera.

usage: python scripts/gen_coach_audio.py [out-dir]          (default: public/audio/arcade)
  Files: sfx_coach_<name>.mp3. Needs ffmpeg on PATH or the imageio-ffmpeg package.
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
    tmp = os.path.join(tempfile.gettempdir(), f"coach_{name}.wav")
    with wave.open(tmp, "wb") as w:
        w.setnchannels(ch); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    dst = os.path.join(OUT, f"sfx_coach_{name}.mp3")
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

# ---------------------------------------------------------------- the coach
t = tt(0.75)
hf = np.array([mtof(56), mtof(60)])  # the coach's two-note horn: a warm major third
y = sum(osc(np.full(n_(0.75), f) * (1 + 0.003 * np.sin(2 * np.pi * 6 * t)), "saw") for f in hf)
y = filt(y, "bp", (220, 2600)) * adsr(0.75, 0.025, 0.25, 0.85, 0.08)
S["horn"] = verb(y + filt(tone(hf[0] * 0.5, 0.75, "square"), "lp", 600) * adsr(0.75, 0.02, 0.2, 0.7, 0.08) * 0.25, 0.5, 0.18)
y = blank(0.42)
for at in (0, 0.2):
    z = sum(tone(f, 0.16, "square") for f in (mtof(71), mtof(75)))
    place(y, filt(z, "bp", (400, 3200)) * adsr(0.16, 0.005, 0.1, 0.8, 0.02) * 0.4, at)
S["horn_car"] = y
y = blank(1.0); place(y, filt(noise(0.85), "hp", 2200) * adsr(0.85, 0.005, 0.25, 0.35, 0.3) * 0.7, 0)
place(y, filt(sweep(1700, 1500, 0.5, "saw", "lin"), "bp", (1200, 2400)) * adsr(0.5, 0.05, 0.2, 0.5, 0.15) * 0.18, 0.05)
place(y, thud(110, 60, 0.2) * 0.5, 0); S["brake"] = y
t = tt(0.7); y = filt(osc(1350 + 160 * np.sin(2 * np.pi * 9 * t) + noise(0.7) * 40, "saw"), "bp", (900, 3200)) * adsr(0.7, 0.03, 0.3, 0.7, 0.2)
S["skid"] = y * 0.6 + filt(noise(0.7), "bp", (1500, 5000)) * adsr(0.7, 0.03, 0.3, 0.4, 0.2) * 0.3
y = blank(0.55); place(y, thud(90, 38, 0.3) * 1.1, 0); place(y, spring(0.4, 120) * 0.25, 0.03); place(y, metal(330, 0.2) * 0.15, 0.01); S["bump"] = y
y = blank(0.4); place(y, thud(130, 50, 0.25), 0); place(y, burst(0.05, 300, 2500, 0.001, 0.02) * 0.5, 0); S["thud"] = y
y = blank(0.7)
for i in range(10): place(y, thud(95, 55, 0.08) * 0.7, i * 0.065); place(y, burst(0.03, 400, 2000, 0.001, 0.01) * 0.25, i * 0.065)
S["rumble"] = y
S["crash"] = verb(crunch(0.8, 8, 520), 0.5, 0.2)
y = blank(1.6); place(y, crunch(1.0, 12, 380) * 1.1, 0); place(y, crunch(0.7, 8, 640) * 0.7, 0.18); place(y, explosion(0.9, 50, 1400) * 0.5, 0.02)
S["crash_big"] = wide(y, 1.0, 0.3)
t = tt(0.8); y = filt(noise(0.8), "bp", (1500, 6000)) * (0.6 + 0.4 * np.sin(2 * np.pi * 23 * t) ** 2) * adsr(0.8, 0.02, 0.3, 0.7, 0.2)
S["scrape"] = y + metal(900, 0.8) * 0.12 * adsr(0.8, 0.02, 0.3, 0.6, 0.2)
y = blank(0.9); place(y, metal(260, 0.8) * 0.6, 0); place(y, thud(140, 60, 0.2) * 0.7, 0); place(y, S["scrape"][: n_(0.5)] * 0.4, 0.06); S["rail"] = verb(y, 0.4, 0.2)
y = blank(0.6); place(y, whoosh(0.5, 300, 1500, 0.8), 0); place(y, spring(0.35, 150) * 0.3, 0); place(y, slide(500, 1100, 0.35, 0.2), 0.02); S["jump"] = y
y = blank(0.8); place(y, thud(80, 30, 0.45) * 1.2, 0); place(y, crunch(0.3, 4, 300) * 0.35, 0); place(y, spring(0.5, 85) * 0.4, 0.04); S["land"] = verb(y, 0.4, 0.15)
y = filt(noise(0.7), "hp", 2600) * adsr(0.7, 0.01, 0.2, 0.5, 0.3); place(y, thud(220, 120, 0.06) * 0.4, 0); S["hiss"] = y  # the door's air hiss
y = blank(1.0); place(y, bell(mtof(88), 0.7, 0.8) * 0.5, 0); place(y, bell(mtof(88), 0.7, 0.8) * 0.45, 0.26); S["bell"] = verb(y, 0.4, 0.18)  # ding-ding

# ---------------------------------------------------------------- riders
S["whoa"] = voice((300, 330, 210), ["o", "o", "a"], 0.6, 0.05, 6, 0.03) * adsr(0.6, 0.04, 0.3, 0.8, 0.12)
S["yelp"] = voice((520, 820, 600), ["i", "e"], 0.32, 0.08, 7, 0.04) * adsr(0.32, 0.01, 0.2, 0.7, 0.06)
S["wee"] = voice((420, 560, 900), ["u", "i", "i"], 0.75, 0.05, 6, 0.03) * adsr(0.75, 0.03, 0.3, 0.85, 0.12)
y = blank(1.6); place(y, crowd(1.4, 10, 300), 0)
for i in range(14): place(y, burst(0.03, 1200, 5000, 0.0005, 0.008) * 0.35, 0.1 + RNG.random() * 1.2)  # claps
S["cheer"] = verb(y * adsr(1.6, 0.05, 0.6, 0.7, 0.4), 0.6, 0.25)
S["grumble"] = (voice((170, 190, 150), ["m", "u", "m"], 0.38, 0.02, 4, 0.05) * adsr(0.38, 0.03, 0.2, 0.8, 0.06)).tolist() + [0.0] * n_(0.04)
S["grumble"] = np.array(S["grumble"]); g2 = voice((190, 150, 140), ["m", "m"], 0.3, 0.02, 4, 0.05) * adsr(0.3, 0.03, 0.2, 0.7, 0.06)
S["grumble"] = np.concatenate([S["grumble"], g2])
y = blank(0.25); place(y, sweep(260, 720, 0.12, "sine") * env(0.12, 0.002, 0.05) * 0.5, 0); place(y, wood(900, 0.06) * 0.3, 0.1); S["hop"] = y
y = blank(1.2); place(y, filt(noise(1.0), "lp", 2500) * env(1.0, 0.003, 0.25), 0); place(y, thud(160, 60, 0.2) * 0.6, 0)
for i in range(16): place(y, sweep(800 + RNG.random() * 1600, 2400 + RNG.random() * 1800, 0.03, "sine") * env(0.03, 0.001, 0.01) * 0.2, 0.05 + RNG.random() * 0.6)
S["splash"] = verb(y, 0.5, 0.2)
y = blank(0.5); place(y, wood(520, 0.1) * 1.0, 0); place(y, sweep(700, 330, 0.35, "sine") * env(0.35, 0.002, 0.12) * 0.5, 0.01); S["bonk"] = y
S["yay"] = voice((380, 560, 470), ["a", "ae", "e", "i"], 0.55, 0.05, 6.5, 0.03) * adsr(0.55, 0.03, 0.3, 0.85, 0.1)

# ---------------------------------------------------------------- stops and fares
y = blank(0.7); place(y, marimba(mtof(79), 0.5) * 0.5, 0); place(y, marimba(mtof(84), 0.5) * 0.45, 0.1); S["stop_near"] = verb(y, 0.4, 0.2)
y = blank(0.9); [place(y, wood(700 + i * 40, 0.05) * 0.25, i * 0.11) for i in range(4)]; place(y, bell(mtof(91), 0.5) * 0.3, 0.42); place(y, bell(mtof(96), 0.5) * 0.25, 0.5); S["boarded"] = y
y = blank(1.0); place(y, metal(1900, 0.1) * 0.25, 0); place(y, thud(220, 140, 0.05) * 0.4, 0.04)
[place(y, burst(0.03, 3000, 8000, 0.0005, 0.01) * 0.25, 0.08 + i * 0.03) for i in range(5)]
place(y, bell(mtof(95), 0.7, 1.4) * 0.45, 0.16); place(y, bell(mtof(100), 0.7, 1.4) * 0.35, 0.22); S["fare"] = verb(y, 0.4, 0.15)  # ka-ching
y = blank(0.6); place(y, sweep(1800, 3600, 0.08, "sine") * env(0.08, 0.002, 0.03) * 0.3, 0); place(y, bell(mtof(98), 0.45, 1.5) * 0.4, 0.04); S["star"] = verb(y, 0.4, 0.25)
y = blank(1.0); [place(y, brass(m, 0.3 if i < 3 else 0.6, 1400) * 0.4, i * 0.22) for i, m in enumerate((55, 54, 53, 52))]; S["missed"] = y

# ---------------------------------------------------------------- the roof turrets
y = blank(0.22); place(y, burst(0.02, 600, 4000, 0.0003, 0.006), 0, 0.8); place(y, sweep(900, 280, 0.08, "sine") * env(0.08, 0.001, 0.03) * 0.6, 0); S["pop"] = y
y = blank(0.4)
for i in range(3): place(y, sweep(300 + i * 120, 1300 + i * 300, 0.07, "sine") * env(0.07, 0.003, 0.03) * 0.5, i * 0.05)
S["bubble"] = verb(y, 0.3, 0.2)
y = blank(0.4); place(y, whoosh(0.25, 300, 900, 0.7), 0); place(y, thud(120, 60, 0.15) * 0.5, 0); S["pie"] = y
y = blank(0.12); place(y, filt(noise(0.06), "bp", (1500, 6000)) * env(0.06, 0.001, 0.02) * 0.8, 0); place(y, wood(1400, 0.04) * 0.3, 0); S["paint"] = y
y = blank(1.0); place(y, burst(0.04, 300, 3000, 0.001, 0.015) * 0.8, 0); place(y, whoosh(0.8, 700, 2200, 0.9), 0.01)
place(y, filt(noise(0.8), "bp", (2500, 7000)) * adsr(0.8, 0.02, 0.3, 0.5, 0.3) * 0.25, 0.02); S["rocket"] = y
t = tt(0.4); y = filt(osc(140 + 60 * np.sign(np.sin(2 * np.pi * 37 * t)), "saw"), "hp", 400) * (0.5 + 0.5 * np.abs(noise(0.4)) ** 0.5) * env(0.4, 0.002, 0.14)
S["zap"] = y * 0.6 + filt(noise(0.4), "bp", (2500, 8000)) * env(0.4, 0.001, 0.06) * 0.4
y = blank(0.6); place(y, whoosh(0.4, 1500, 5000, 0.6), 0); [place(y, bell(mtof(96 + k * 3), 0.3, 1.6) * 0.15, 0.05 + k * 0.04) for k in range(4)]; S["snow"] = verb(y, 0.5, 0.3)
y = blank(0.3); place(y, sweep(2600, 500, 0.22, "sine") * env(0.22, 0.002, 0.09) * 0.6, 0); place(y, sweep(5200, 1000, 0.22, "sine") * env(0.22, 0.002, 0.05) * 0.2, 0); S["laser"] = y
y = blank(0.3); place(y, thud(220, 90, 0.12) * 0.7, 0); place(y, burst(0.06, 600, 4000, 0.001, 0.02) * 0.5, 0); S["hit"] = y
y = blank(0.5); place(y, filt(noise(0.3), "lp", 1800) * env(0.3, 0.002, 0.07), 0); place(y, thud(160, 70, 0.15) * 0.6, 0)
for i in range(6): place(y, sweep(500 + RNG.random() * 900, 200, 0.05, "sine") * env(0.05, 0.002, 0.02) * 0.2, 0.03 + RNG.random() * 0.15)
S["splat"] = y
y = blank(1.4); place(y, explosion(1.0, 70, 2600), 0); S["boom"] = wide(y, 0.9, 0.28)
y = blank(2.4); place(y, explosion(1.7, 45, 2000) * 1.2, 0); place(y, thud(60, 18, 1.3) * 1.2, 0)
for i in range(12): place(y, burst(0.08, 300, 4000, 0.001, 0.03) * 0.3, 0.2 + RNG.random() * 1.2)
S["boom_big"] = wide(y, 1.4, 0.34)

# ---------------------------------------------------------------- the Road Rascals
t = tt(1.4); f = 95 + 25 * np.sin(2 * np.pi * 0.6 * t) + 30 * (t / 1.4)
y = filt(osc(f, "square") * 0.5 + osc(f * 2.02, "saw") * 0.3, "bp", (200, 2200)) * (0.7 + 0.3 * np.sign(np.sin(2 * np.pi * np.cumsum(f / 2) / SR)))
S["raider"] = y * np.sin(np.pi * np.clip(t / 1.4, 0, 1)) ** 0.8  # a buzzing two-stroke moped
y = blank(1.0)
for i, p in enumerate((420, 470, 440, 500)):
    place(y, voice((p, p * 1.1, p * 0.9), ["e", "e"] if i else ["ae", "e"], 0.14, 0.2, 9, 0.05, 1.1, "pulse") * adsr(0.14, 0.01, 0.1, 0.6, 0.03) * 0.6, i * 0.16)
S["rascal"] = y  # the Rascals' cackle
y = blank(0.9); place(y, metal(680, 0.5) * 0.5, 0); place(y, thud(170, 90, 0.08) * 0.5, 0)
for i in range(9): place(y, metal(1400 + RNG.random() * 900, 0.06) * 0.18, 0.08 + i * 0.05)  # the chain
S["hook"] = y
y = blank(0.8)
for i in range(4): place(y, sweep(180 + i * 60, 520 + i * 80, 0.12, "sine") * env(0.12, 0.01, 0.06) * 0.6, i * 0.12)
place(y, filt(noise(0.5), "lp", 600) * env(0.5, 0.01, 0.2) * 0.3, 0); S["goo"] = y
y = blank(1.4); place(y, crunch(0.7, 9, 600), 0); place(y, burst(0.04, 400, 4000, 0.001, 0.02) * 0.6, 0)
place(y, slide(1400, 300, 0.5, 0.3), 0.12); [place(y, bell(mtof(90 + k * 2), 0.3, 1.3) * 0.2, 0.3 + k * 0.05) for k in range(5)]
S["takedown"] = wide(y, 0.8, 0.26)

# ---------------------------------------------------------------- bombs
y = blank(0.8); place(y, filt(noise(0.15), "lp", 900) * env(0.15, 0.003, 0.05) * 0.6, 0); place(y, slide(900, 260, 0.55, 0.45), 0.05); S["banana"] = y
y = blank(0.9); place(y, filt(noise(0.6), "lp", 500) * env(0.6, 0.02, 0.2) * 0.6, 0)
for i in range(5): place(y, sweep(240, 120 + i * 10, 0.1, "sine") * env(0.1, 0.01, 0.05) * 0.4, 0.05 + i * 0.1)
S["glue"] = y
y = blank(0.5); place(y, wood(260, 0.15) * 0.7, 0); place(y, thud(140, 60, 0.2) * 0.8, 0); place(y, metal(520, 0.25) * 0.2, 0); S["drop"] = y
y = blank(2.0); place(y, slide(500, 2400, 0.6, 0.35), 0); place(y, filt(noise(0.6), "bp", (2000, 7000)) * adsr(0.6, 0.05, 0.3, 0.6, 0.1) * 0.25, 0)
place(y, explosion(0.6, 110, 4000) * 0.7, 0.62)
for i in range(30): place(y, burst(0.012, 2500, 9000, 0.0003, 0.004) * 0.4, 0.7 + RNG.random() * 1.0)  # the crackle
S["firework"] = wide(y, 1.0, 0.35)
y = blank(2.6); place(y, thud(70, 30, 1.0) * 1.5, 0); place(y, filt(noise(0.3), "lp", 1500) * env(0.3, 0.002, 0.08), 0)
place(y, thud(70, 30, 0.8) * 1.1, 0.32)
place(y, burst(0.2, 400, 9000, 0.001, 0.05) * 1.2, 0.5); place(y, filt(noise(2.0), "lp", 240) * adsr(2.0, 0.1, 0.8, 0.5, 1.0) * 1.1, 0.52)
S["drum"] = wide(y, 1.5, 0.38)  # the thunder drum: two taiko hits and a thunderclap
t = tt(3.2); f = 75 * (1.06 - 0.12 * (t / 3.2))
y = filt(osc(f, "saw") * (0.6 + 0.4 * np.sign(np.sin(2 * np.pi * f * 2 * t))), "lp", 900) * 0.6 + filt(noise(3.2), "bp", (300, 1200)) * 0.15
y *= np.sin(np.pi * np.clip(t / 3.2, 0, 1)) ** 1.4
S["plane"] = pan_sweep(y, -0.9, 0.9)
S["whistle"] = sweep(2400, 700, 1.1, "sine") * adsr(1.1, 0.05, 0.4, 0.9, 0.06) * 0.5 + filt(noise(1.1), "bp", (1500, 3500)) * 0.04

# ---------------------------------------------------------------- the world
y = blank(2.2); place(y, filt(noise(2.0), "lp", 260) * adsr(2.0, 0.2, 0.8, 0.6, 0.8) * 1.0, 0)
for i in range(26): place(y, wood(160 + RNG.random() * 260, 0.1) * (0.3 + RNG.random() * 0.4), RNG.random() * 1.7)
S["rocks"] = wide(y, 1.0, 0.3)
y = blank(0.9)
for i in range(3): place(y, mix(marimba(mtof(84), 0.18) * 0.5, tone(mtof(84), 0.12, "square") * env(0.12, 0.003, 0.05) * 0.15), i * 0.18)
S["warn"] = y
t = tt(2.0); y = filt(noise(2.0), "bp", (300, 1400)) * (0.4 + 0.6 * np.sin(np.pi * np.clip(t / 2.0, 0, 1)) ** 2)
S["gust"] = pan_sweep(y * adsr(2.0, 0.4, 0.6, 0.8, 0.6), 0.6, -0.6)
y = blank(3.0); place(y, burst(0.25, 300, 9000, 0.001, 0.06) * 1.2, 0); place(y, filt(noise(2.8), "lp", 220) * adsr(2.8, 0.08, 1.0, 0.5, 1.3) * 1.3, 0.06)
place(y, thud(70, 25, 1.4) * 0.8, 0.04); S["storm"] = wide(y, 1.5, 0.4)
S["moo"] = voice((118, 128, 98), ["m", "u", "o"], 1.1, 0.05, 3, 0.02, 0.72) * adsr(1.1, 0.12, 0.4, 0.85, 0.25)
t = tt(0.75); y = voice((340, 360, 320), ["ae", "a", "ae"], 0.75, 0.08, 9, 0.0, 1.05) * (0.7 + 0.3 * np.sin(2 * np.pi * 14 * t)) * adsr(0.75, 0.04, 0.3, 0.8, 0.12)
S["baa"] = y

# ---------------------------------------------------------------- legs, stages, the boss, menus
y = blank(1.2); place(y, whoosh(0.4, 400, 2200, 0.4), 0); place(y, S["horn"][: n_(0.4)] * 0.4, 0.1)
place(y, arp([67, 72, 76, 79], 0.06, 0.4, "marimba", 0.4), 0.38); place(y, thud(120, 55, 0.3) * 0.5, 0.38); S["leg"] = verb(y, 0.5, 0.2)
S["leg_clear"] = verb(arp([72, 76, 79, 84, 88, 91], 0.07, 0.4, "marimba", 0.5), 0.5, 0.22)
y = blank(3.0); place(y, arp([60, 64, 67, 72, 76, 79], 0.08, 0.35), 0)
[place(y, brass(m, 1.4, 3000) * 0.36, 0.55) for m in (72, 76, 79, 84)]; place(y, thud(110, 45, 0.5) * 0.8, 0.55)
[place(y, bell(mtof(96 + k * 2), 0.5, 1.3) * 0.12, 0.6 + k * 0.08) for k in range(6)]; place(y, S["horn"] * 0.3, 1.5); place(y, crowd(1.2, 8, 320) * 0.35, 0.7)
S["stage_clear"] = wide(y, 1.0, 0.3)
y = blank(2.8); place(y, brass(33, 2.3, 800) * 0.9, 0); place(y, brass(40, 2.3, 800) * 0.6, 0); place(y, brass(45, 1.8, 1000) * 0.35, 0.5)
place(y, thud(80, 24, 0.9), 0, 0.9); place(y, thud(80, 24, 0.9), 0.9, 0.75); place(y, thud(80, 24, 0.9), 1.55, 0.6); place(y, S["rascal"] * 0.4, 1.9)
S["boss"] = wide(y, 1.2, 0.32)
y = blank(1.6); place(y, thud(60, 16, 1.2) * 1.6, 0); place(y, crunch(0.5, 8, 260) * 0.7, 0); place(y, filt(noise(1.2), "lp", 380) * env(1.2, 0.003, 0.4), 0)
[place(y, burst(0.06, 200, 2500, 0.001, 0.02) * 0.35, 0.1 + RNG.random() * 0.6) for _ in range(10)]
S["slam"] = wide(y, 1.1, 0.32)
S["fail"] = verb(arp([64, 60, 57, 52], 0.13, 0.4, "brass", 0.4), 0.5, 0.2)
y = blank(0.1); place(y, wood(1800, 0.05) * 0.6, 0); S["tick"] = y
y = blank(0.4); [place(y, marimba(mtof(m), 0.15) * 0.35, i * 0.045) for i, m in enumerate((84, 88, 91, 96))]; S["combo"] = y
y = blank(1.8); place(y, whoosh(0.8, 300, 2600, 0.5), 0); place(y, arp([62, 69, 74, 78, 81, 86], 0.09, 0.6, "bell", 0.3), 0.3); S["region"] = verb(y, 0.8, 0.32)
y = blank(1.4); place(y, engine(0.7, 30, 70, 6) * adsr(0.7, 0.05, 0.3, 0.9, 0.2) * 0.5, 0); place(y, S["horn"] * 0.5, 0.25)
place(y, arp([67, 71, 74, 79], 0.05, 0.35, "marimba", 0.4), 0.7); S["start"] = verb(y, 0.5, 0.2)
y = blank(0.07); place(y, wood(1500, 0.05) * 0.6, 0); place(y, burst(0.015, 2000, 8000, 0.0005, 0.004) * 0.3, 0); S["tap"] = y
S["open"] = whoosh(0.3, 450, 2400, 0.7)
y = blank(0.7); place(y, S["fare"][: n_(0.6)] * 0.8, 0); S["buy"] = y
S["upgrade"] = verb(arp([67, 72, 76, 79, 84, 88], 0.05, 0.25), 0.4, 0.2)
y = blank(0.5); place(y, metal(420, 0.25) * 0.4, 0); place(y, burst(0.03, 1000, 6000, 0.0005, 0.008) * 0.6, 0); place(y, wood(900, 0.06) * 0.4, 0.1); S["equip"] = y
S["whoosh"] = whoosh(0.34, 280, 1800, 0.8)

# ---------------------------------------------------------------- pickups and power-ups
y = blank(0.3); place(y, bell(mtof(91), 0.22, 1.3) * 0.45, 0); place(y, bell(mtof(98), 0.22, 1.3) * 0.35, 0.05); S["coin"] = y
y = blank(0.7); [place(y, bell(mtof(91 + (i % 3) * 3), 0.25, 1.2) * 0.25, i * 0.04) for i in range(8)]; S["cash"] = y
S["heart"] = verb(arp([72, 76, 79, 84, 88, 91], 0.07, 0.45, "bell", 0.45), 0.5, 0.25)
y = arp([62, 66, 69, 74, 78, 81, 86], 0.04, 0.16); place(y, whoosh(0.3, 600, 3200, 0.35), 0); S["power"] = y
y = blank(0.6); place(y, metal(2200, 0.06) * 0.4, 0); place(y, wood(1300, 0.05) * 0.5, 0.0); place(y, metal(1700, 0.08) * 0.5, 0.12); place(y, wood(1000, 0.05) * 0.5, 0.12)
place(y, arp([76, 83], 0.06, 0.3, "bell", 0.25), 0.22); S["belt"] = y  # click-clack: seatbelts on
t = tt(1.0); y = sum(tone(mtof(m), 1.0) * (1 + 0.004 * np.sin(2 * np.pi * 5 * t)) * 0.2 for m in (74, 81, 86, 93)) * adsr(1.0, 0.08, 0.3, 0.6, 0.3)
place(y, sweep(400, 2400, 0.4, "tri") * env(0.4, 0.05, 0.15) * 0.2, 0); S["shield"] = verb(y, 0.6, 0.3)
t = tt(0.9); y = osc(220 * (1 + 2.5 * (t / 0.9)) * (1 + 0.02 * np.sin(2 * np.pi * 30 * t)), "tri") * adsr(0.9, 0.05, 0.3, 0.7, 0.2) * 0.4
S["magnet"] = verb(y + filt(noise(0.9), "bp", (800, 3000)) * adsr(0.9, 0.2, 0.3, 0.3, 0.2) * 0.1, 0.4, 0.2)
y = blank(1.2); place(y, sweep(800, 90, 1.0, "saw") * adsr(1.0, 0.02, 0.4, 0.8, 0.2) * 0.25, 0); place(y, whoosh(1.0, 2400, 300, 0.6), 0); S["slowmo"] = verb(filt(y, "lp", 3000), 0.8, 0.3)
y = blank(0.6); place(y, wood(320, 0.15) * 0.8, 0); place(y, thud(170, 70, 0.2) * 0.6, 0); place(y, arp([74, 79, 86], 0.05, 0.25, "bell", 0.3), 0.12); S["crate"] = y

src = open(os.path.join(HERE, "..", "src", "coach", "sound.ts"), encoding="utf-8").read()
arr = src[src.index("export const COACH_SFX = ["): src.index("] as const;")]
names = re.findall(r'"([a-z0-9_]+)"', arr)
missing = [n for n in names if n not in S]
assert not missing, missing
gear = open(os.path.join(HERE, "..", "src", "coach", "gear.ts"), encoding="utf-8").read()
gun_sfx = re.findall(r'sfx: "([a-z0-9_]+)"', gear)
assert gun_sfx and all(g in names for g in gun_sfx), gun_sfx
only = sys.argv[2:]  # optional: just these names
for n in names:
    if not only or n in only: write(n, S[n])
print("done:", len(names), "sounds")
