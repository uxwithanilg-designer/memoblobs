"""Brinefire Corsairs: Pirate Ship Battle sound effects, synthesised from scratch (numpy + scipy; no samples, all
original): creaking timbers, sails filling, the bow cutting waves, the boost; every cannon shot (round shot, chain shot,
grapeshot, fire shot, frost shot, bomb shell, thunder shot, star shot), enemy cannons, mortar shells whistling in,
splashes, wood splintering and big hits, burning and freezing; the specials (powder kegs, fire barrels, the mortar
barrage, the chain storm, lightning, the whirlpool); sinking ships, explosions and rams; the enemy horns, the ship's
bell, fort guns and towers, hauling treasure, the merchant, the storm wind and thunder, gulls; the sea monsters and
ghost ships (intro, roars, hits, spits, frost breath, lava, the tentacles, phase changes, the fall); gold, hearts,
powers, chests, barrels and bottles, crew level-ups; the mission, voyage and level fanfares and the menu sounds. The
music is played live in the game (src/brine/music.ts).

The big sounds are stereo: a centred dry hit with a different reverb tail in each ear, so they open up wide like a
surround mix. The game pans every sound by where it happens around you.

usage: python scripts/gen_brine_audio.py [out-dir] [names...]   (default: public/audio/arcade)
  Files: sfx_brine_<name>.mp3. Needs ffmpeg on PATH or the imageio-ffmpeg package.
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
RNG = np.random.default_rng(20261223)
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
    tmp = os.path.join(tempfile.gettempdir(), f"brine_{name}.wav")
    with wave.open(tmp, "wb") as w:
        w.setnchannels(ch); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    dst = os.path.join(OUT, f"sfx_brine_{name}.mp3")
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



def mbox(f, d):
    """a music-box tine: bright, quick, slightly out of tune"""
    t = tt(d)
    y = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / (d * k)) for r, a, k in ((1, 1, 0.45), (2.01, 0.35, 0.2), (3.03, 0.18, 0.1), (5.6, 0.1, 0.04)))
    return mix(y, burst(min(d, 0.01), 3000, 9000, 0.0003, 0.002) * 0.15)


def tune(ms, step, d=0.5, g=0.45, slow=1.0):
    y = blank(step * len(ms) * slow + d)
    for i, m in enumerate(ms):
        if m is None: continue
        place(y, mbox(mtof(m) * (1 + 0.004 * RNG.standard_normal()), d) * g, i * step * (1 + (slow - 1) * i / max(1, len(ms))))
    return y


def ratchet(d, n, f=2200, accel=1.0):
    y = blank(d)
    for i in range(n):
        k = i / max(1, n - 1); at = d * 0.9 * (k ** accel)
        place(y, mix(wood(f * (0.9 + 0.2 * RNG.random()), 0.03) * 0.5, burst(0.01, 2500, 8000, 0.0003, 0.002) * 0.3), at)
    return y


def lubdub(g=1.0):
    y = blank(0.7); place(y, thud(70, 38, 0.16) * g, 0); place(y, thud(60, 34, 0.14) * g * 0.7, 0.19); return filt(y, "lp", 400)

# ---------------------------------------------------------------- war kit
def taiko(f=72, d=0.6, g=1.0):
    y = blank(d); place(y, thud(f * 1.9, f * 0.55, d * 0.8) * g, 0); place(y, filt(noise(0.06), "bp", (180, 900)) * env(0.06, 0.001, 0.02) * 0.5 * g, 0)
    return filt(y, "lp", 2400)


def clang(f=620, d=0.5, g=0.6): return mix(metal(f, d) * g, burst(0.02, 2500, 9000, 0.0003, 0.004) * 0.4 * g)


def choir(ms, d, g=0.3, vow=("a", "o")):
    y = blank(d)
    for i, m in enumerate(ms):
        f = mtof(m)
        v = voice((f * 0.99, f, f * 0.995), [vow[i % len(vow)], vow[(i + 1) % len(vow)]], d, 0.05, 5 + i * 0.4, 0.018, 0.85 + i * 0.04)
        place(y, v * adsr(d, d * 0.25, d * 0.4, 0.8, d * 0.35) * g, 0)
    return y


def growl(d, f, g=0.7, vow=("o", "a", "u")):
    y = voice((f * 1.1, f * 1.3, f * 0.7), list(vow), d, 0.3, 9, 0.09, 0.75)
    return mix(y * g, filt(noise(d), "lp", 700) * adsr(d, 0.02, 0.3, 0.4, 0.2) * g * 0.4)


def swish(d, f0, f1, g=0.7): return whoosh(d, f0, f1, g)


def fanfare(ms, step, d, g=0.3, bright=3400):
    y = blank(step * len(ms) + d)
    for i, m in enumerate(ms): place(y, brass(m, d, bright) * g, i * step)
    return y



# ---------------------------------------------------------------- sea kit
def cannon(g=1.0, low=60, crack=3200, d=1.4):
    """a ship's cannon: a sharp crack, a deep boom and a rolling tail across the water"""
    y = blank(d)
    place(y, burst(0.03, 1200, 9000, 0.0003, 0.008) * 0.9 * g, 0)
    place(y, thud(low * 2.2, low * 0.6, d * 0.55) * 1.2 * g, 0.002)
    place(y, filt(noise(d), "lp", crack) * env(d, 0.001, 0.09) * 0.9 * g, 0)
    place(y, filt(noise(d), "lp", 420) * env(d, 0.01, d * 0.35) * 0.7 * g, 0.03)
    return y


def creakw(d=0.7, f=180, g=0.5):
    """a wooden creak: a slow grinding pitch with a rough edge"""
    t = tt(d)
    f0 = f * (1 + 0.25 * np.sin(2 * np.pi * 1.3 * t) + 0.08 * np.sin(2 * np.pi * 23 * t))
    y = osc(f0, "saw") * (0.6 + 0.4 * np.sign(np.sin(2 * np.pi * np.cumsum(np.full(len(t), 38.0)) / SR)))
    return filt(filt(y, "bp", (f * 1.5, f * 9)), "lp", 2600) * adsr(d, 0.08, 0.3, 0.7, 0.2) * g


def wave_(d, g=0.6, lo=200, hi=2400):
    """a wave washing: band noise swelling and falling"""
    t = tt(d)
    y = filt(noise(d), "bp", (lo, hi))
    return y * np.sin(np.pi * np.clip(t / d, 0, 1)) ** 1.6 * g


def splashw(d=0.8, g=0.8, size=1.0):
    y = blank(d)
    place(y, thud(160 / size, 50 / size, 0.2) * 0.6 * g, 0)
    place(y, burst(d * 0.8, 500, 6000, 0.002, d * 0.22) * 0.8 * g, 0)
    for _ in range(int(6 * size)): place(y, burst(0.03, 2500, 9000, 0.0005, 0.01) * 0.25 * g, RNG.random() * d * 0.6)
    return filt(y, "lp", 7000)


def splinter(d=0.5, g=0.7):
    y = blank(d)
    place(y, wood(320, 0.15) * 0.8 * g, 0)
    place(y, thud(180, 70, 0.15) * 0.6 * g, 0)
    for i in range(9): place(y, wood(600 + RNG.random() * 1600, 0.06) * 0.35 * g, 0.01 + RNG.random() * d * 0.5)
    place(y, burst(0.2, 700, 5000, 0.001, 0.05) * 0.5 * g, 0)
    return y


def whistle(d, f0=2400, f1=700, g=0.4):
    """a falling shell's whistle"""
    return sweep(f0, f1, d, "sine") * adsr(d, d * 0.3, 0.3, 0.9, 0.05) * g


def seagull(g=0.4):
    y = blank(1.2)
    for i, at in enumerate((0, 0.32, 0.55)):
        d = 0.22 if i < 2 else 0.4
        v = voice((1500, 1900, 1100), ["e", "a"], d, 0.18, 14, 0.05, 1.7, "tri")
        place(y, v * adsr(d, 0.01, 0.1, 0.7, 0.06) * g, at)
    return filt(y, "hp", 700)


def thunderw(d=3.0, g=1.0):
    y = blank(d)
    place(y, burst(0.05, 1500, 9000, 0.0003, 0.015) * 0.8 * g, 0)
    place(y, filt(noise(d), "lp", 260) * adsr(d, 0.05, 0.6, 0.5, d * 0.5) * 1.1 * g, 0.04)
    for _ in range(8): place(y, filt(noise(0.4), "lp", 600) * env(0.4, 0.01, 0.12) * 0.5 * g, 0.1 + RNG.random() * d * 0.6)
    return y


def boil(d, g=0.5, f=900):
    y = blank(d)
    for _ in range(int(d * 40)): place(y, sweep(f * (0.6 + RNG.random()), f * 1.8, 0.04) * env(0.04, 0.002, 0.012) * 0.3 * g, RNG.random() * d)
    return y


def drop_(d=0.4, f=900, g=0.5):
    """a water drop / bubble blip"""
    return sweep(f, f * 2.4, d * 0.25) * env(d * 0.25, 0.001, 0.03) * g


S = {}
# ---------------------------------------------------------------- menu
S["tap"] = mix(wood(1400, 0.05) * 0.6, burst(0.01, 2000, 7000, 0.0003, 0.003) * 0.2)
y = blank(0.6); place(y, swish(0.3, 500, 2200, 0.5), 0); place(y, bell(mtof(81), 0.45, 1.0) * 0.25, 0.08); place(y, creakw(0.3, 220, 0.12), 0); S["open"] = verb(y, 0.4, 0.2)
y = blank(0.9); [place(y, bell(mtof(m), 0.5, 1.2) * 0.3, i * 0.06) for i, m in enumerate((79, 84, 88, 91))]; [place(y, bell(mtof(96), 0.2, 1.4) * 0.15, 0.05 + i * 0.05) for i in range(4)]; S["buy"] = verb(y, 0.5, 0.25)
y = blank(0.6); place(y, clang(780, 0.4, 0.45), 0); place(y, wood(500, 0.1) * 0.5, 0.02); S["equip"] = verb(y, 0.4, 0.2)
y = blank(1.1); [place(y, bell(mtof(m), 0.5, 1.1) * 0.3, i * 0.08) for i, m in enumerate((74, 78, 81, 86))]; place(y, shimmer(0.4, 90, 6, 0.12), 0.25); place(y, wood(260, 0.12) * 0.4, 0); S["upgrade"] = wide(y, 0.7, 0.3)
y = blank(2.4); place(y, cannon(0.7, 55), 0); place(y, fanfare([57, 64, 69], 0.14, 0.9, 0.28), 0.1); place(y, wave_(1.6, 0.25), 0.2); place(y, bell(mtof(81), 1.0, 0.9) * 0.25, 0.5); S["start"] = wide(y, 1.2, 0.35)
S["whoosh"] = swish(0.4, 300, 2400, 0.7)
y = blank(0.32); place(y, bell(mtof(93), 0.22, 1.4) * 0.5, 0); place(y, bell(mtof(98), 0.2, 1.4) * 0.35, 0.04); S["coin"] = y

# ---------------------------------------------------------------- your ship
y = blank(1.4); place(y, whoosh(1.2, 180, 900, 0.6), 0); place(y, filt(noise(1.2), "lp", 300) * adsr(1.2, 0.2, 0.4, 0.6, 0.4) * 0.5, 0); place(y, thud(90, 50, 0.3) * 0.3, 0.15); S["sail"] = y
S["creak"] = mix(creakw(0.9, 170, 0.5), creakw(0.6, 240, 0.25))
y = blank(1.2); place(y, wave_(1.1, 0.7, 250, 3000), 0); place(y, splashw(0.5, 0.35), 0.1); S["bow"] = filt(y, "lp", 6000)
y = blank(1.4); place(y, whoosh(1.2, 250, 2600, 0.9), 0); place(y, wave_(1.3, 0.6, 400, 4500), 0.05); place(y, sweep(120, 320, 0.8, "tri") * env(0.8, 0.02, 0.3) * 0.2, 0); S["boost"] = wide(y, 0.6, 0.2)
y = blank(0.6); place(y, splinter(0.45, 0.8), 0); place(y, voice((240, 270, 160), ["a", "u"], 0.3, 0.25, 6, 0.04, 0.85) * 0.45, 0.02); S["hurt"] = y
y = blank(1.0); [place(y, bell(mtof(m), 0.6, 1.0) * 0.28, i * 0.07) for i, m in enumerate((76, 81, 84, 88))]; [place(y, wood(700 + i * 120, 0.05) * 0.25, 0.05 + i * 0.09) for i in range(4)]; S["heal"] = verb(y, 0.8, 0.35)
y = blank(1.0); place(y, lubdub(0.9), 0); [place(y, bell(mtof(m), 0.5, 1.1) * 0.3, 0.15 + i * 0.07) for i, m in enumerate((79, 83, 86, 91))]; S["heart"] = verb(y, 0.6, 0.3)
y = blank(1.1); place(y, sweep(300, 1400, 0.4, "tri") * env(0.4, 0.01, 0.2) * 0.3, 0); place(y, shimmer(0.6, 86, 8, 0.2), 0.1); place(y, bell(mtof(91), 0.6, 1.2) * 0.3, 0.3); S["power"] = wide(y, 0.7, 0.3)
y = blank(1.0); place(y, clang(520, 0.8, 0.6), 0); place(y, clang(780, 0.6, 0.35), 0.03); place(y, sweep(200, 600, 0.5, "tri") * env(0.5, 0.02, 0.2) * 0.2, 0); S["shield"] = wide(y, 0.8, 0.3)
y = blank(1.4); place(y, creakw(0.4, 150, 0.4), 0); place(y, wood(260, 0.12) * 0.7, 0.35); [place(y, bell(mtof(m), 0.5, 1.3) * 0.25, 0.45 + i * 0.05) for i, m in enumerate((84, 88, 91, 96, 100))]; place(y, shimmer(0.6, 91, 8, 0.15), 0.5); S["chest"] = wide(y, 0.8, 0.3)
y = blank(0.6); place(y, wood(220, 0.15) * 0.8, 0); place(y, thud(130, 60, 0.2) * 0.5, 0); place(y, splashw(0.3, 0.2), 0.02); [place(y, bell(mtof(91 + i * 3), 0.2, 1.3) * 0.2, 0.08 + i * 0.05) for i in range(3)]; S["barrel"] = y
y = blank(0.9); place(y, drop_(0.4, 700, 0.4), 0); place(y, burst(0.05, 3000, 9000, 0.0005, 0.01) * 0.3, 0.05); place(y, bell(mtof(88), 0.6, 1.0) * 0.25, 0.12); place(y, shimmer(0.4, 93, 5, 0.12), 0.2); S["bottle"] = verb(y, 0.6, 0.3)
y = blank(2.0); place(y, fanfare([62, 66, 69, 74], 0.09, 0.8, 0.3), 0); place(y, crowd(1.0, 7, 240) * 0.5, 0.1); place(y, cannon(0.35, 70), 0.4); place(y, bell(mtof(86), 1.0, 0.9) * 0.25, 0.4); S["crew_up"] = wide(y, 1.0, 0.32)

# ---------------------------------------------------------------- cannon shot
S["cannon"] = wide(cannon(1.0, 60), 1.0, 0.28)
y = blank(1.5); place(y, cannon(0.9, 66), 0); place(y, ratchet(0.25, 7, 1500, 1.0) * 0.5, 0.01); place(y, swish(0.4, 1500, 400, 0.4), 0.02); S["cannon_chain"] = wide(y, 1.0, 0.28)
y = blank(1.4); place(y, cannon(0.8, 72, 5000), 0); [place(y, burst(0.03, 2500, 9000, 0.0005, 0.01) * 0.4, 0.02 + RNG.random() * 0.15) for _ in range(12)]; S["cannon_grape"] = wide(y, 0.9, 0.28)
y = blank(1.6); place(y, cannon(0.9, 58), 0); place(y, filt(noise(1.0), "bp", (300, 2600)) * adsr(1.0, 0.02, 0.3, 0.5, 0.4) * 0.45, 0.02); place(y, swish(0.6, 300, 1500, 0.4), 0.02); S["cannon_fire"] = wide(y, 1.0, 0.3)
y = blank(1.5); place(y, cannon(0.8, 66), 0); place(y, shimmer(0.4, 96, 8, 0.18), 0.04); place(y, sweep(3200, 1400, 0.4) * env(0.4, 0.005, 0.15) * 0.2, 0.02); S["cannon_frost"] = wide(y, 1.0, 0.3)
y = blank(1.8); place(y, cannon(1.1, 48), 0); place(y, thud(90, 30, 0.6) * 0.7, 0.02); place(y, whistle(0.7, 900, 1500, 0.15), 0.1); S["cannon_bomb"] = wide(y, 1.2, 0.3)
y = blank(1.6); place(y, cannon(0.8, 62), 0); place(y, zap(2400, 300, 0.25, "saw", 0.5), 0.01); place(y, burst(0.3, 3000, 9000, 0.001, 0.05) * 0.4, 0.02); S["cannon_thunder"] = wide(y, 1.0, 0.3)
y = blank(1.8); place(y, cannon(0.8, 64), 0); place(y, shimmer(0.7, 91, 12, 0.22), 0.03); place(y, sweep(800, 2400, 0.5, "tri") * env(0.5, 0.01, 0.2) * 0.25, 0.02); S["cannon_star"] = wide(y, 1.1, 0.32)
y = cannon(0.8, 54, 2200, 1.6); S["foe_cannon"] = verb(filt(y, "lp", 3600), 1.0, 0.35)
y = blank(1.3); place(y, thud(110, 40, 0.5) * 1.0, 0); place(y, burst(0.05, 800, 5000, 0.0005, 0.02) * 0.6, 0); place(y, filt(noise(1.0), "lp", 380) * env(1.0, 0.01, 0.3) * 0.6, 0.02); S["mortar_fire"] = wide(y, 1.0, 0.3)
S["whistle"] = whistle(1.1, 2600, 650, 0.5)
S["splash"] = splashw(0.8, 0.8)
y = blank(1.8); place(y, splashw(1.5, 1.0, 2.0), 0); place(y, thud(90, 30, 0.6) * 0.8, 0); place(y, wave_(1.6, 0.5, 150, 1800), 0.1); S["big_splash"] = wide(y, 1.2, 0.3)
S["hit_wood"] = splinter(0.5, 0.8)
y = blank(1.3); place(y, splinter(0.6, 1.0), 0); place(y, explosion(1.0, 60, 2200) * 0.7, 0); place(y, creakw(0.6, 130, 0.3), 0.2); S["hit_big"] = wide(y, 1.0, 0.3)
y = blank(1.4); place(y, filt(noise(1.3), "bp", (250, 2400)) * adsr(1.3, 0.05, 0.3, 0.6, 0.5) * 0.6, 0); [place(y, burst(0.03, 1500, 6000, 0.0005, 0.01) * 0.3, RNG.random() * 1.2) for _ in range(14)]; S["burn"] = y
y = blank(1.0); place(y, sweep(3200, 1300, 0.3) * env(0.3, 0.003, 0.1) * 0.3, 0); place(y, shimmer(0.5, 98, 8, 0.2), 0.02); [place(y, burst(0.02, 4000, 10000, 0.0003, 0.005) * 0.3, 0.05 + i * 0.05) for i in range(8)]; S["freeze"] = verb(y, 0.6, 0.3)
y = blank(0.7); place(y, zap(2600, 200, 0.3, "saw", 0.55), 0); place(y, burst(0.25, 2500, 9000, 0.001, 0.05) * 0.4, 0); S["zap"] = y

# ---------------------------------------------------------------- specials
y = blank(1.2); place(y, wood(240, 0.15) * 0.7, 0); place(y, splashw(0.4, 0.4), 0.05); place(y, sweep(2000, 4000, 0.5) * env(0.5, 0.01, 0.2) * 0.1, 0.1); place(y, burst(0.6, 3000, 8000, 0.01, 0.2) * 0.2, 0.15); S["keg"] = y
y = blank(2.0); place(y, explosion(1.8, 55, 3000) * 1.0, 0); place(y, splashw(1.2, 0.7, 1.8), 0.02); place(y, splinter(0.5, 0.5), 0.03); S["keg_boom"] = wide(y, 1.4, 0.3)
y = blank(1.6); [place(y, wood(220 + i * 30, 0.12) * 0.5, i * 0.12) for i in range(4)]; place(y, filt(noise(1.2), "bp", (300, 2600)) * adsr(1.2, 0.1, 0.3, 0.6, 0.4) * 0.5, 0.3); place(y, swish(0.6, 200, 1200, 0.4), 0.3); S["barrels"] = wide(y, 1.0, 0.3)
y = blank(2.4); [place(y, thud(110, 40, 0.4) * 0.8, i * 0.22) for i in range(5)]; [place(y, whistle(0.9, 2600, 900, 0.2), 0.3 + i * 0.22) for i in range(5)]; S["mortar"] = wide(y, 1.2, 0.3)
y = blank(2.0); [place(y, cannon(0.5, 70), i * 0.09) for i in range(6)]; place(y, ratchet(0.8, 14, 1500, 1.0) * 0.5, 0.02); place(y, swish(1.0, 1500, 300, 0.5), 0.05); S["chainstorm"] = wide(y, 1.3, 0.32)
y = blank(3.0); place(y, zap(3200, 120, 0.5, "saw", 0.6), 0); place(y, thunderw(2.6, 1.0), 0.05); S["thunder"] = wide(y, 1.6, 0.35)
y = blank(3.0); t = tt(3.0); place(y, filt(noise(3.0), "bp", (120, 1400)) * (0.5 + 0.5 * np.sin(2 * np.pi * (1 + 3 * t / 3.0) * t)) * adsr(3.0, 0.5, 0.6, 0.7, 0.8) * 0.8, 0); place(y, sweep(260, 70, 2.8) * adsr(2.8, 0.4, 0.5, 0.6, 0.6) * 0.4, 0); place(y, boil(2.5, 0.4, 700), 0.2); S["whirl"] = pan_sweep(y, -0.7, 0.7)
y = blank(3.4); place(y, creakw(1.6, 120, 0.6), 0); place(y, creakw(1.2, 90, 0.4), 0.6); place(y, boil(2.6, 0.6, 600), 0.4); place(y, wave_(2.6, 0.6, 120, 1500), 0.5); place(y, splinter(0.6, 0.5), 0.1); S["sink"] = wide(y, 1.4, 0.32)
y = blank(2.0); place(y, explosion(1.8, 50, 2800) * 1.1, 0); place(y, splinter(0.6, 0.6), 0.02); S["explode"] = wide(y, 1.4, 0.32)
y = blank(1.2); place(y, thud(140, 40, 0.4) * 1.2, 0); place(y, splinter(0.7, 1.0), 0.01); place(y, creakw(0.5, 110, 0.5), 0.1); S["ram"] = wide(y, 0.9, 0.28)

# ---------------------------------------------------------------- the enemy, forts and the sea
y = blank(2.0); place(y, brass(43, 1.6, 1200) * 0.5, 0); place(y, brass(43.3, 1.6, 900) * 0.3, 0.02); S["foe_horn"] = wide(y, 1.4, 0.4)
y = blank(2.4); [place(y, bell(mtof(77), 1.8, 0.9) * 0.45, i * 0.5) for i in range(2)]; S["bell"] = wide(y, 1.4, 0.4)
y = blank(1.8); place(y, cannon(1.0, 50, 2600, 1.6), 0); place(y, thud(80, 30, 0.6) * 0.6, 0.01); S["fort_fire"] = wide(filt(y, "lp", 4200), 1.3, 0.35)
y = blank(0.8); place(y, burst(0.1, 600, 4000, 0.001, 0.03) * 0.8, 0); place(y, thud(150, 60, 0.3) * 0.8, 0); [place(y, burst(0.04, 900, 4000, 0.0005, 0.012) * 0.3, 0.03 + RNG.random() * 0.3) for _ in range(8)]; S["tower_hit"] = y
y = blank(3.0); place(y, explosion(1.6, 45, 2200) * 0.9, 0); [place(y, thud(100 + RNG.random() * 60, 35, 0.4) * 0.5, 0.2 + RNG.random() * 1.4) for _ in range(8)]; place(y, filt(noise(2.4), "lp", 500) * adsr(2.4, 0.2, 0.6, 0.5, 0.8) * 0.6, 0.2); place(y, splashw(1.2, 0.6, 2.0), 1.2); S["tower_fall"] = wide(y, 1.6, 0.32)
y = blank(1.2); place(y, ratchet(0.9, 10, 900, 1.0) * 0.6, 0); place(y, creakw(0.9, 200, 0.3), 0); place(y, wave_(1.0, 0.3, 300, 2600), 0.1); S["haul"] = y
y = blank(0.25); place(y, bell(mtof(88), 0.2, 1.2) * 0.4, 0); place(y, wood(1600, 0.04) * 0.3, 0); S["mark_tick"] = y
y = blank(0.8); place(y, splinter(0.4, 0.6), 0); place(y, bell(mtof(76), 0.5, 0.8) * 0.3, 0.02); S["merchant_hit"] = y
y = blank(2.2); place(y, fanfare([64, 69, 73, 76], 0.1, 0.9, 0.3), 0); place(y, bell(mtof(81), 1.2, 0.9) * 0.3, 0.3); place(y, crowd(1.0, 7, 300) * 0.4, 0.2); S["merchant_saved"] = wide(y, 1.2, 0.32)
y = blank(4.0); t = tt(4.0); place(y, filt(noise(4.0), "bp", (180, 1600)) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.35 * t)) * adsr(4.0, 0.8, 1.0, 0.8, 1.0) * 0.7, 0); place(y, whoosh(3.6, 300, 1200, 0.4), 0.2); place(y, whoosh(3.0, 1500, 500, 0.3), 0.6); S["storm_wind"] = pan_sweep(y, 0.6, -0.6)
S["thunder_clap"] = wide(thunderw(3.2, 1.0), 1.8, 0.4)
S["gull"] = verb(seagull(0.45), 0.8, 0.3)

# ---------------------------------------------------------------- sea bosses
y = blank(4.0); place(y, brass(36, 3.0, 1100) * 0.45, 0); place(y, thud(60, 25, 1.2) * 1.0, 0); place(y, growl(2.0, 80, 0.7), 0.5); place(y, wave_(3.0, 0.5, 100, 1400), 0.3); place(y, choir([48, 51, 55], 2.5, 0.15, ("o", "u")), 0.6); S["boss_intro"] = wide(y, 2.0, 0.4)
y = blank(2.6); place(y, growl(2.0, 70, 1.0), 0); place(y, growl(1.8, 52, 0.6, ("u", "o", "a")), 0.08); place(y, filt(noise(2.0), "lp", 300) * adsr(2.0, 0.1, 0.5, 0.6, 0.6) * 0.5, 0); S["boss_roar"] = wide(y, 1.6, 0.4)
y = blank(0.9); place(y, thud(110, 40, 0.4) * 1.0, 0); place(y, burst(0.08, 400, 3000, 0.001, 0.03) * 0.6, 0); place(y, growl(0.4, 110, 0.3), 0.02); S["boss_hit"] = y
y = blank(2.4); place(y, explosion(2.0, 40, 2400) * 1.0, 0); place(y, splashw(1.6, 0.8, 2.2), 0.02); place(y, wave_(2.0, 0.5, 120, 1400), 0.2); S["boss_burst"] = wide(y, 1.6, 0.35)
y = blank(1.2); place(y, boil(0.4, 0.5, 500), 0); place(y, swish(0.6, 300, 1500, 0.5), 0.1); place(y, sweep(500, 140, 0.5, "saw") * env(0.5, 0.01, 0.2) * 0.25, 0.1); S["boss_spit"] = y
y = blank(2.2); place(y, filt(noise(2.0), "bp", (1500, 7000)) * adsr(2.0, 0.1, 0.4, 0.7, 0.6) * 0.6, 0); place(y, shimmer(1.4, 96, 12, 0.18), 0.1); place(y, growl(1.2, 90, 0.3, ("a", "u")), 0); S["boss_frost"] = wide(y, 1.3, 0.35)
y = blank(2.0); place(y, thud(90, 30, 0.6) * 0.9, 0); place(y, boil(1.6, 0.6, 400), 0.05); place(y, filt(noise(1.6), "bp", (200, 2000)) * adsr(1.6, 0.05, 0.4, 0.5, 0.6) * 0.5, 0.05); S["boss_lava"] = wide(y, 1.2, 0.32)
y = blank(2.6); place(y, growl(1.6, 60, 0.9), 0); place(y, taiko(50, 1.0, 1.0), 0); place(y, brass(38, 1.8, 1000) * 0.4, 0.3); place(y, thunderw(1.8, 0.5), 0.4); S["boss_phase"] = wide(y, 1.6, 0.4)
y = blank(5.0); place(y, growl(2.0, 70, 0.9, ("a", "o", "u")), 0); place(y, explosion(2.0, 40, 2200) * 0.8, 0.4); place(y, splashw(2.0, 0.8, 2.5), 1.0); place(y, wave_(3.4, 0.5, 100, 1200), 1.2); place(y, fanfare([57, 62, 66, 69], 0.12, 1.2, 0.25), 2.2); place(y, bell(mtof(81), 1.6, 0.9) * 0.3, 2.6); S["boss_down"] = wide(y, 2.0, 0.4)
y = blank(1.8); place(y, choir([69, 72, 76], 1.4, 0.2, ("o", "u")), 0); place(y, sweep(900, 200, 1.2, "sine") * adsr(1.2, 0.1, 0.4, 0.6, 0.4) * 0.25, 0.1); place(y, shimmer(1.0, 84, 9, 0.12), 0.2); S["ghost_fade"] = wide(y, 1.4, 0.45)
y = blank(1.6); place(y, wave_(1.2, 0.6, 150, 2000), 0); place(y, splashw(0.8, 0.6, 1.5), 0.3); place(y, thud(80, 30, 0.6) * 0.8, 0.5); place(y, boil(0.6, 0.3, 500), 0.1); S["tentacle"] = wide(y, 1.2, 0.32)

# ---------------------------------------------------------------- missions, voyages and levels
y = blank(2.2); place(y, brass(50, 1.2, 1800) * 0.4, 0); place(y, cannon(0.5, 64), 0); place(y, fanfare([57, 64], 0.2, 0.8, 0.25), 0.35); place(y, bell(mtof(81), 1.0, 0.9) * 0.2, 0.5); S["leg_start"] = wide(y, 1.2, 0.35)
y = blank(2.2); place(y, fanfare([62, 66, 69, 74], 0.1, 0.9, 0.3), 0); [place(y, bell(mtof(m), 1.0, 1.0) * 0.2, 0.4) for m in (74, 81, 86)]; place(y, shimmer(0.8, 90, 8, 0.12), 0.45); S["leg_clear"] = wide(y, 1.2, 0.32)
y = blank(4.2); place(y, fanfare([57, 62, 66, 69], 0.12, 0.8, 0.3), 0); [place(y, brass(m, 2.0, 3200) * 0.26, 0.5) for m in (50, 57, 62, 66, 69)]; [place(y, cannon(0.4, 60), 0.5 + i * 0.3) for i in range(3)]
place(y, crowd(1.4, 9, 260) * 0.4, 0.6); place(y, shimmer(1.4, 90, 14, 0.15), 0.7); place(y, bell(mtof(86), 1.4, 0.9) * 0.3, 2.4); S["stage_clear"] = wide(y, 1.6, 0.35)
y = blank(3.4); place(y, brass(43, 2.8, 1500) * 0.4, 0); place(y, choir([55, 59, 62, 67], 3.0, 0.18, ("o", "a")), 0.2); place(y, wave_(2.4, 0.4), 0.2); place(y, bell(mtof(79), 2.0, 0.8) * 0.3, 0.6); S["level"] = wide(y, 1.8, 0.4)
y = blank(0.9); [place(y, mix(bell(mtof(84), 0.18, 1.3) * 0.35, beep(84, 0.12, "square", 0.12)), i * 0.22) for i in range(3)]; S["warn"] = y
y = blank(0.1); place(y, wood(1900, 0.05) * 0.6, 0); S["tick"] = y
y = blank(0.5); [place(y, bell(mtof(m), 0.25, 1.4) * 0.3, i * 0.045) for i, m in enumerate((86, 90, 93, 98))]; S["combo"] = y
y = blank(1.0); place(y, bell(mtof(81), 0.6, 0.9) * 0.3, 0); place(y, bell(mtof(88), 0.6, 0.9) * 0.22, 0.12); S["hint"] = verb(y, 0.7, 0.35)
y = blank(2.2); place(y, brass(47, 0.5, 1400) * 0.4, 0); place(y, brass(46, 0.5, 1300) * 0.4, 0.35); place(y, brass(45, 1.0, 1200) * 0.45, 0.7); place(y, boil(1.0, 0.3, 500), 0.8); S["fail"] = wide(y, 1.2, 0.35)
y = blank(1.4); [place(y, bell(mtof(m), 0.7, 1.0) * 0.28, i * 0.09) for i, m in enumerate((74, 79, 83))]; place(y, wood(400, 0.1) * 0.4, 0); S["checkpoint"] = verb(y, 0.8, 0.3)

src = open(os.path.join(HERE, "..", "src", "brine", "sound.ts"), encoding="utf-8").read()
arr = src[src.index("export const BRINE_SFX = ["): src.index("] as const;")]
names = re.findall(r'"([a-z0-9_]+)"', arr)
missing = [n for n in names if n not in S]
assert not missing, missing
gear = open(os.path.join(HERE, "..", "src", "brine", "gear.ts"), encoding="utf-8").read()
gear_sfx = re.findall(r'sfx: "([a-z0-9_]+)"', gear)
assert gear_sfx and all(g in names for g in gear_sfx), gear_sfx
only = sys.argv[2:]  # optional: just these names
for n in names:
    if not only or n in only: write(n, S[n])
print("done:", len(names), "sounds")
