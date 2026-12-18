"""Umbra Legion: Shadow Army sound effects, synthesised from scratch (numpy + scipy; no samples, all original): armoured
footsteps, the dash, hurts and heals; coins, hearts, power orbs, the Aegis shield and treasure chests; every blade
(swings, heavy swings, the scythe spin, slashes, crushing hits, the hammer slam, crits, the Umbral Burst); the eight
sidearms (hand crossbow, shadow staff, rune bow, hand cannon, storm wand, soul repeater, dragon cannon, eclipse orb);
the six bombs (soul bomb, fire flask, frost orb, thunder rune, black hole, meteor call), burning and freezing; the
ARISE call (a choir of the dead and a deep bell), shadows rising, souls, shadow hits and deaths, the legion full; the
enemy army (grunts, brutes, giants, wolf riders, hexers, archers, giant stomps, war cries), the war horns and taiko
drums, the banner, cages and freed captives, war totems hit and toppled, the relic cart, checkpoints; the realm lords
(intro, roar, hits, slams, fire, phase change, the fall); the battle, stage and level fanfares and the menu sounds.
The music is played live in the game (src/umbra/music.ts).

The big sounds are stereo: a centred dry hit with a different reverb tail in each ear, so they open up wide like a
surround mix. The game pans every sound by where it happens around you.

usage: python scripts/gen_umbra_audio.py [out-dir] [names...]   (default: public/audio/arcade)
  Files: sfx_umbra_<name>.mp3. Needs ffmpeg on PATH or the imageio-ffmpeg package.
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
RNG = np.random.default_rng(20261219)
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
    tmp = os.path.join(tempfile.gettempdir(), f"umbra_{name}.wav")
    with wave.open(tmp, "wb") as w:
        w.setnchannels(ch); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    dst = os.path.join(OUT, f"sfx_umbra_{name}.mp3")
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


S = {}
# ---------------------------------------------------------------- menu
S["tap"] = mix(wood(1400, 0.05) * 0.6, burst(0.01, 2000, 7000, 0.0003, 0.003) * 0.2)
y = blank(0.5); place(y, swish(0.3, 500, 2200, 0.5), 0); place(y, bell(mtof(79), 0.4, 1.0) * 0.25, 0.08); S["open"] = verb(y, 0.4, 0.2)
y = blank(0.8); [place(y, bell(mtof(m), 0.5, 1.2) * 0.3, i * 0.06) for i, m in enumerate((79, 83, 86, 91))]; place(y, clang(1800, 0.3, 0.2), 0); S["buy"] = verb(y, 0.5, 0.25)
y = blank(0.6); place(y, clang(900, 0.4, 0.5), 0); place(y, swish(0.2, 2000, 5000, 0.3), 0); S["equip"] = verb(y, 0.4, 0.2)
y = blank(1.0); [place(y, bell(mtof(m), 0.5, 1.1) * 0.3, i * 0.08) for i, m in enumerate((72, 76, 79, 84))]; place(y, shimmer(0.4, 91, 6, 0.12), 0.25); S["upgrade"] = wide(y, 0.7, 0.3)
y = blank(2.0); place(y, taiko(70, 0.8), 0); place(y, fanfare([55, 62, 67], 0.14, 0.9, 0.3), 0.05); place(y, choir([55, 62, 67, 71], 1.4, 0.18), 0.2); S["start"] = wide(y, 1.2, 0.35)
S["whoosh"] = swish(0.4, 300, 2400, 0.7)
y = blank(0.3); place(y, bell(mtof(91), 0.22, 1.4) * 0.5, 0); place(y, bell(mtof(96), 0.2, 1.4) * 0.35, 0.04); S["coin"] = y

# ---------------------------------------------------------------- the knight
y = blank(0.22); place(y, thud(140, 70, 0.08) * 0.5, 0); place(y, burst(0.05, 300, 1600, 0.002, 0.02) * 0.4, 0); place(y, metal(1400, 0.08) * 0.08, 0.01); S["step"] = y
y = blank(0.5); place(y, swish(0.35, 400, 3000, 0.8), 0); place(y, sweep(300, 900, 0.25, "tri") * env(0.25, 0.005, 0.1) * 0.25, 0); S["dash"] = y
y = blank(0.4); place(y, voice((220, 260, 150), ["a", "u"], 0.28, 0.25, 6, 0.04, 0.85) * 0.6, 0); place(y, clang(700, 0.25, 0.3), 0); place(y, thud(160, 60, 0.12) * 0.5, 0); S["hurt"] = y
y = blank(1.0); [place(y, bell(mtof(m), 0.6, 1.0) * 0.28, i * 0.07) for i, m in enumerate((76, 79, 84, 88))]; place(y, choir([64, 71, 76], 0.8, 0.12), 0); S["heal"] = verb(y, 0.8, 0.35)
y = blank(0.9); [place(y, bell(mtof(m), 0.5, 1.2) * 0.35, i * 0.06) for i, m in enumerate((84, 88, 91, 96))]; place(y, thud(90, 60, 0.15) * 0.3, 0); S["heart"] = verb(y, 0.6, 0.3)
y = blank(1.2); place(y, sweep(300, 1400, 0.5, "saw") * env(0.5, 0.01, 0.3) * 0.15, 0); place(y, shimmer(0.6, 84, 9, 0.2), 0.05); place(y, choir([72, 76, 79], 0.9, 0.12), 0.1); S["power"] = wide(y, 0.9, 0.3)
y = blank(1.0); place(y, metal(420, 0.8) * 0.4, 0); place(y, sweep(600, 1600, 0.4) * env(0.4, 0.01, 0.2) * 0.3, 0); place(y, shimmer(0.5, 88, 7, 0.12), 0.1); S["shield"] = wide(y, 0.8, 0.3)
y = blank(1.2); place(y, wood(260, 0.12) * 0.7, 0); place(y, metal(300, 0.3) * 0.25, 0); place(y, sweep(200, 120, 0.25, "saw") * env(0.25, 0.01, 0.1) * 0.15, 0.03)
[place(y, bell(mtof(m), 0.45, 1.3) * 0.25, 0.18 + i * 0.05) for i, m in enumerate((84, 88, 91, 96, 100))]; S["chest"] = verb(y, 0.7, 0.3)
y = blank(0.6); [place(y, bell(mtof(m), 0.35, 1.6) * 0.32, i * 0.04) for i, m in enumerate((96, 100, 103))]; S["gem"] = verb(y, 0.5, 0.3)

# ---------------------------------------------------------------- blades
S["swing"] = mix(swish(0.22, 700, 3600, 0.8), sweep(2600, 1200, 0.18, "saw") * env(0.18, 0.003, 0.05) * 0.05)
S["swing_heavy"] = mix(swish(0.4, 250, 1900, 1.0), filt(noise(0.4), "lp", 400) * env(0.4, 0.05, 0.15) * 0.4)
y = blank(0.3); place(y, burst(0.06, 1200, 6000, 0.0005, 0.02) * 0.6, 0); place(y, thud(220, 90, 0.08) * 0.5, 0); place(y, metal(1600, 0.12) * 0.12, 0); S["slash_hit"] = y
y = blank(0.6); place(y, thud(130, 40, 0.3) * 1.0, 0); place(y, burst(0.1, 300, 3000, 0.001, 0.04) * 0.7, 0); place(y, clang(380, 0.4, 0.35), 0); S["heavy_hit"] = verb(y, 0.4, 0.2)
y = blank(0.8); [place(y, swish(0.22, 500 + i * 300, 3200, 0.6), i * 0.12) for i in range(4)]; S["spin"] = pan_sweep(y, -0.8, 0.8)
y = explosion(0.9, 60, 1800); place(y, clang(240, 0.6, 0.4), 0); S["slam"] = wide(y, 1.0, 0.3)
y = blank(0.5); place(y, clang(2200, 0.35, 0.5), 0); place(y, burst(0.04, 3000, 10000, 0.0003, 0.008) * 0.5, 0); place(y, bell(mtof(96), 0.3, 1.5) * 0.3, 0.02); S["crit"] = verb(y, 0.4, 0.25)
y = blank(2.6); place(y, sweep(80, 400, 0.6, "saw") * adsr(0.6, 0.3, 0.2, 0.8, 0.1) * 0.25, 0); place(y, explosion(1.8, 50, 3200), 0.55)
place(y, choir([50, 57, 62, 66], 1.6, 0.22, ("a", "o")), 0.55); place(y, bell(mtof(38), 2.0, 0.6) * 0.6, 0.55); place(y, shimmer(1.0, 86, 12, 0.16), 0.7); S["burst"] = wide(y, 1.6, 0.4)

# ---------------------------------------------------------------- sidearms
y = blank(0.4); place(y, wood(900, 0.06) * 0.6, 0); place(y, sweep(1800, 600, 0.12, "tri") * env(0.12, 0.002, 0.04) * 0.4, 0.005); place(y, swish(0.18, 2000, 5000, 0.3), 0.02); S["xbow"] = y
y = blank(0.8); place(y, sweep(200, 900, 0.5, "saw") * env(0.5, 0.02, 0.25) * 0.15, 0); place(y, voice((300, 380, 260), ["o", "u"], 0.5, 0.2, 5, 0.03, 0.9) * 0.25, 0); place(y, swish(0.5, 400, 1200, 0.4), 0); S["staff"] = verb(y, 0.6, 0.3)
y = blank(0.5); [place(y, sweep(2400 + i * 300, 700, 0.18, "tri") * env(0.18, 0.002, 0.06) * 0.3, i * 0.03) for i in range(3)]; place(y, bell(mtof(91), 0.3, 1.2) * 0.15, 0); S["rune"] = verb(y, 0.4, 0.25)
y = explosion(0.7, 90, 4200); place(y, burst(0.03, 2000, 9000, 0.0003, 0.006) * 0.8, 0); S["cannon"] = wide(y, 0.8, 0.25)
y = blank(0.6); [place(y, burst(0.04, 2500, 9000, 0.0005, 0.01) * 0.6, RNG.random() * 0.25) for _ in range(9)]; place(y, sweep(3000, 400, 0.4, "square") * env(0.4, 0.002, 0.12) * 0.12, 0); place(y, thud(160, 60, 0.15) * 0.3, 0.02); S["storm"] = y
y = blank(0.14); place(y, sweep(1600, 700, 0.07, "pulse") * env(0.07, 0.001, 0.02) * 0.45, 0); place(y, burst(0.02, 1500, 5000, 0.0005, 0.005) * 0.3, 0); S["repeat"] = y
y = blank(1.1); place(y, filt(noise(0.9), "lp", 1400) * adsr(0.9, 0.02, 0.3, 0.5, 0.3) * 0.8, 0); place(y, thud(120, 50, 0.3) * 0.8, 0); place(y, growl(0.6, 120, 0.3), 0.02); S["dragon"] = wide(y, 0.9, 0.3)
y = blank(1.2); place(y, sweep(120, 60, 0.9, "sine") * env(0.9, 0.01, 0.4) * 0.9, 0); place(y, choir([62, 69], 0.8, 0.15, ("o", "u")), 0); place(y, burst(0.2, 400, 3000, 0.01, 0.08) * 0.4, 0); S["eclipse"] = wide(y, 1.0, 0.35)
y = blank(0.2); place(y, burst(0.04, 1500, 7000, 0.0005, 0.01) * 0.6, 0); place(y, wood(700, 0.05) * 0.4, 0); S["bolt_hit"] = y
y = blank(0.4); [place(y, burst(0.03, 3000, 10000, 0.0003, 0.006) * 0.6, i * 0.04) for i in range(5)]; place(y, sweep(2600, 800, 0.25, "square") * env(0.25, 0.002, 0.07) * 0.12, 0); S["zap"] = y

# ---------------------------------------------------------------- bombs
y = blank(0.5); place(y, swish(0.4, 300, 1400, 0.7), 0); place(y, wood(500, 0.06) * 0.3, 0); S["throw"] = y
y = explosion(1.4, 55, 2600); place(y, choir([50, 57], 1.0, 0.2, ("o", "u")), 0); place(y, sweep(900, 120, 0.7) * env(0.7, 0.005, 0.3) * 0.35, 0); S["bomb_soul"] = wide(y, 1.2, 0.35)
y = explosion(1.2, 80, 3200); place(y, filt(noise(1.6), "bp", (300, 2400)) * adsr(1.6, 0.05, 0.6, 0.5, 0.6) * 0.5, 0.05); place(y, burst(0.03, 3000, 9000, 0.0003, 0.008) * 0.6, 0); S["bomb_fire"] = wide(y, 1.2, 0.35)
y = blank(1.6); place(y, thud(120, 60, 0.3) * 0.6, 0); [place(y, bell(mtof(m), 0.9, 1.6) * 0.25, 0.03 + i * 0.03) for i, m in enumerate((96, 99, 103, 108))]
[place(y, burst(0.03, 4000, 11000, 0.0003, 0.006) * 0.4, 0.05 + RNG.random() * 0.6) for _ in range(12)]; place(y, swish(0.8, 3000, 800, 0.4), 0); S["bomb_frost"] = wide(y, 1.2, 0.4)
y = blank(1.8); place(y, burst(0.06, 2000, 10000, 0.0003, 0.02) * 1.0, 0); place(y, explosion(1.6, 45, 3800), 0.02)
[place(y, burst(0.05, 2500, 9000, 0.0005, 0.015) * 0.5, 0.1 + RNG.random() * 0.8) for _ in range(10)]; S["bomb_thunder"] = wide(y, 1.6, 0.4)
y = blank(2.4); place(y, sweep(40, 160, 1.4, "saw") * adsr(1.4, 0.4, 0.6, 0.8, 0.2) * 0.3, 0); place(y, swish(1.4, 3000, 200, 0.7), 0); place(y, explosion(1.0, 40, 2000), 1.4); place(y, choir([38, 45], 1.4, 0.2, ("u", "o")), 0.1); S["bomb_hole"] = wide(y, 1.6, 0.4)
y = blank(2.6); place(y, swish(0.9, 3500, 300, 0.9), 0); place(y, explosion(1.6, 35, 3000) * 1.0, 0.85); place(y, explosion(1.2, 45, 2600) * 0.7, 1.2); place(y, thud(70, 25, 0.9) * 0.8, 0.85); S["bomb_meteor"] = wide(y, 1.8, 0.4)
y = blank(0.9); place(y, filt(noise(0.8), "bp", (500, 3000)) * adsr(0.8, 0.05, 0.4, 0.5, 0.3) * 0.5, 0); [place(y, burst(0.02, 2000, 6000, 0.0005, 0.005) * 0.4, RNG.random() * 0.6) for _ in range(8)]; S["burn"] = y
y = blank(0.8); [place(y, bell(mtof(m), 0.5, 1.8) * 0.3, i * 0.04) for i, m in enumerate((100, 103, 107))]; [place(y, burst(0.02, 5000, 12000, 0.0003, 0.004) * 0.4, RNG.random() * 0.3) for _ in range(6)]; S["freeze"] = verb(y, 0.6, 0.3)

# ---------------------------------------------------------------- the legion
y = blank(3.2); place(y, sweep(60, 30, 2.6) * env(2.6, 0.05, 1.2) * 0.8, 0); place(y, bell(mtof(33), 2.8, 0.7) * 0.7, 0.02)
place(y, choir([45, 52, 57, 60, 64], 2.4, 0.26, ("a", "o", "u")), 0.05); place(y, swish(1.2, 200, 1800, 0.5), 0); place(y, taiko(60, 0.9), 0); place(y, shimmer(1.4, 81, 12, 0.12), 0.4)
S["arise"] = wide(y, 1.8, 0.42)
y = blank(0.9); place(y, sweep(120, 420, 0.6, "saw") * env(0.6, 0.05, 0.25) * 0.15, 0); place(y, voice((200, 280, 240), ["u", "o"], 0.6, 0.2, 5, 0.03, 0.8) * 0.25, 0); place(y, swish(0.6, 200, 1200, 0.4), 0); S["rise"] = verb(y, 0.6, 0.3)
y = blank(0.6); place(y, bell(mtof(84), 0.5, 0.8) * 0.25, 0); place(y, sweep(700, 1100, 0.4) * env(0.4, 0.02, 0.2) * 0.15, 0); S["soul"] = verb(y, 0.5, 0.35)
y = blank(0.25); place(y, burst(0.06, 600, 3000, 0.001, 0.02) * 0.5, 0); place(y, thud(160, 70, 0.08) * 0.4, 0); place(y, sweep(500, 300, 0.1, "tri") * env(0.1, 0.002, 0.04) * 0.15, 0); S["shadow_hit"] = y
y = blank(0.8); place(y, swish(0.6, 1200, 200, 0.5), 0); place(y, voice((240, 200, 120), ["o", "u"], 0.5, 0.3, 5, 0.04, 0.8) * 0.2, 0); S["shadow_die"] = verb(y, 0.5, 0.3)
y = blank(0.7); [place(y, beep(m, 0.12, "square", 0.25), i * 0.12) for i, m in enumerate((76, 72))]; place(y, clang(500, 0.3, 0.2), 0); S["army_full"] = y

# ---------------------------------------------------------------- the enemy army
S["grunt_die"] = mix(growl(0.4, 190, 0.6, ("a", "u")), burst(0.05, 300, 1500, 0.002, 0.02) * 0.4)
S["brute_die"] = mix(growl(0.7, 110, 0.8, ("o", "a", "u")), thud(110, 40, 0.3) * 0.6)
y = blank(1.6); place(y, growl(1.1, 70, 0.9, ("o", "a", "u")), 0); place(y, thud(80, 25, 0.8) * 1.0, 0.5); place(y, explosion(0.8, 40, 900) * 0.5, 0.55); S["giant_die"] = wide(y, 1.2, 0.3)
y = blank(0.9); place(y, voice((520, 700, 300), ["o", "u"], 0.6, 0.25, 7, 0.06, 1.1) * 0.5, 0); place(y, growl(0.4, 200, 0.4), 0.2); S["rider_die"] = y
y = blank(0.8); place(y, voice((300, 420, 360), ["i", "a"], 0.5, 0.2, 9, 0.06, 1.1) * 0.3, 0); place(y, sweep(400, 1600, 0.5, "saw") * env(0.5, 0.02, 0.2) * 0.12, 0); place(y, shimmer(0.3, 80, 5, 0.1), 0.1); S["mage_cast"] = verb(y, 0.5, 0.3)
y = blank(0.4); place(y, wood(600, 0.05) * 0.5, 0); place(y, swish(0.3, 3000, 1200, 0.4), 0.01); S["arrow"] = y
y = blank(0.2); place(y, wood(450, 0.06) * 0.6, 0); place(y, burst(0.03, 900, 4000, 0.0005, 0.008) * 0.4, 0); S["arrow_hit"] = y
y = blank(0.9); place(y, thud(70, 28, 0.6) * 1.0, 0); place(y, filt(noise(0.5), "lp", 500) * env(0.5, 0.005, 0.15) * 0.5, 0); S["giant_stomp"] = wide(y, 0.8, 0.25)
y = blank(1.4); place(y, voice((330, 520, 260), ["o", "u", "u"], 1.2, 0.12, 5, 0.03, 1.0) * 0.6, 0); S["wolf"] = wide(y, 1.2, 0.4)
y = blank(1.4); place(y, crowd(1.2, 10, 200), 0); place(y, taiko(80, 0.5) * 0.6, 0); S["war_cry"] = wide(y, 1.0, 0.35)

# ---------------------------------------------------------------- the battlefield
y = blank(2.6); place(y, brass(43, 2.2, 1600) * 0.6, 0); place(y, brass(50, 1.6, 1800) * 0.35, 0.4); place(y, filt(noise(2.2), "lp", 300) * adsr(2.2, 0.2, 0.6, 0.5, 0.6) * 0.2, 0); S["horn"] = wide(y, 1.8, 0.45)
y = blank(2.0); [place(y, taiko(64 if i % 4 == 0 else 82, 0.5, 1.0 if i % 4 == 0 else 0.6), t) for i, t in enumerate((0, 0.25, 0.5, 0.62, 0.75, 1.0, 1.25, 1.37))]; S["drums"] = wide(y, 1.2, 0.3)
y = blank(1.0); place(y, swish(0.6, 300, 900, 0.5), 0); place(y, fanfare([67, 72], 0.12, 0.5, 0.2), 0.1); S["banner"] = verb(y, 0.7, 0.3)
y = blank(0.9); place(y, clang(300, 0.6, 0.6), 0); place(y, wood(220, 0.12) * 0.6, 0); place(y, metal(180, 0.5) * 0.3, 0.05); [place(y, burst(0.03, 1500, 6000, 0.0005, 0.01) * 0.3, 0.05 + i * 0.05) for i in range(4)]; S["cage_open"] = verb(y, 0.6, 0.3)
y = blank(1.4); place(y, crowd(1.0, 7, 360), 0); [place(y, bell(mtof(m), 0.5, 1.1) * 0.2, 0.1 + i * 0.08) for i, m in enumerate((79, 84, 88))]; S["freed"] = wide(y, 1.0, 0.3)
y = blank(0.4); place(y, wood(180, 0.14) * 0.8, 0); place(y, burst(0.06, 400, 2500, 0.001, 0.02) * 0.4, 0); S["tower_hit"] = y
y = blank(2.6); place(y, crunch(0.8, 12, 260), 0); place(y, thud(70, 25, 0.9) * 1.0, 0.6); place(y, explosion(1.2, 40, 1400) * 0.7, 0.62)
[place(y, wood(150 + RNG.random() * 200, 0.12) * 0.4, 0.7 + RNG.random() * 0.9) for _ in range(8)]; S["tower_fall"] = wide(y, 1.6, 0.35)
y = blank(1.2); [place(y, wood(160 + (i % 2) * 40, 0.1) * 0.35, i * 0.15) for i in range(8)]; place(y, filt(noise(1.2), "lp", 300) * 0.25, 0); S["cart"] = y
y = blank(0.3); place(y, bell(mtof(81), 0.25, 1.0) * 0.4, 0); place(y, wood(1500, 0.05) * 0.3, 0); S["hold_tick"] = y
y = blank(1.2); [place(y, bell(mtof(m), 0.6, 1.1) * 0.3, i * 0.08) for i, m in enumerate((72, 79, 84))]; place(y, choir([60, 67, 72], 0.9, 0.12), 0.1); S["checkpoint"] = verb(y, 0.8, 0.35)

# ---------------------------------------------------------------- the realm lords
y = blank(4.2); place(y, brass(38, 2.4, 1400) * 0.7, 0); place(y, taiko(55, 1.0), 0); place(y, taiko(55, 1.0), 0.9); place(y, taiko(50, 1.2, 1.2), 1.8)
place(y, growl(1.6, 80, 0.9), 1.9); place(y, choir([38, 45, 50, 53], 2.2, 0.22, ("a", "o")), 1.8); place(y, explosion(1.2, 35, 1600) * 0.6, 1.85); S["boss_intro"] = wide(y, 2.0, 0.4)
y = blank(2.2); place(y, growl(1.8, 75, 1.0, ("o", "a", "a", "u")), 0); place(y, filt(noise(1.8), "lp", 900) * adsr(1.8, 0.08, 0.6, 0.5, 0.5) * 0.4, 0); S["boss_roar"] = wide(y, 1.4, 0.4)
y = blank(0.4); place(y, thud(110, 50, 0.2) * 0.7, 0); place(y, clang(260, 0.3, 0.3), 0); place(y, burst(0.04, 600, 3000, 0.0005, 0.01) * 0.4, 0); S["boss_hit"] = y
y = explosion(1.6, 35, 2200); place(y, thud(60, 20, 1.0) * 1.0, 0); place(y, clang(160, 0.9, 0.35), 0); S["boss_slam"] = wide(y, 1.6, 0.4)
y = blank(1.6); place(y, filt(noise(1.4), "bp", (250, 2600)) * adsr(1.4, 0.06, 0.6, 0.6, 0.4) * 0.8, 0); place(y, growl(0.8, 100, 0.4), 0); place(y, thud(90, 40, 0.4) * 0.5, 0); S["boss_fire"] = wide(y, 1.2, 0.35)
y = blank(2.6); place(y, growl(1.4, 70, 0.9), 0); place(y, taiko(50, 1.0, 1.2), 0.1); place(y, brass(36, 1.8, 1300) * 0.5, 0.2); place(y, choir([36, 43, 48], 1.8, 0.2, ("o", "u")), 0.3); S["boss_phase"] = wide(y, 1.6, 0.4)
y = blank(5.0); place(y, growl(2.0, 90, 1.0, ("a", "o", "u", "u")), 0); place(y, explosion(1.8, 30, 2000), 0.6); place(y, thud(60, 18, 1.4) * 1.0, 1.2)
place(y, fanfare([55, 60, 64, 67, 72], 0.14, 1.4, 0.28), 2.0); place(y, choir([60, 64, 67, 72], 2.4, 0.2, ("a", "o")), 2.2); place(y, shimmer(1.6, 84, 14, 0.15), 2.4); S["boss_down"] = wide(y, 2.0, 0.38)

# ---------------------------------------------------------------- battles, stages and realms
y = blank(2.0); place(y, brass(48, 1.2, 1800) * 0.4, 0); place(y, taiko(70, 0.7), 0); place(y, taiko(80, 0.5, 0.7), 0.35); place(y, fanfare([55, 62], 0.2, 0.8, 0.25), 0.4); S["leg_start"] = wide(y, 1.2, 0.35)
y = blank(2.2); place(y, fanfare([60, 64, 67, 72], 0.1, 0.9, 0.3), 0); place(y, taiko(70, 0.6), 0); [place(y, bell(mtof(m), 1.0, 1.0) * 0.2, 0.4) for m in (72, 79, 84)]; place(y, shimmer(0.8, 88, 8, 0.12), 0.45); S["leg_clear"] = wide(y, 1.2, 0.32)
y = blank(4.0); place(y, fanfare([55, 60, 64, 67], 0.12, 0.8, 0.3), 0); [place(y, brass(m, 2.0, 3200) * 0.28, 0.5) for m in (48, 55, 60, 64, 67)]; place(y, taiko(60, 1.0, 1.2), 0.5)
place(y, choir([60, 64, 67, 72, 76], 2.6, 0.2, ("a", "o")), 0.55); place(y, shimmer(1.4, 88, 14, 0.15), 0.7); place(y, bell(mtof(84), 1.4, 0.9) * 0.3, 2.4); S["stage_clear"] = wide(y, 1.6, 0.35)
y = blank(3.4); place(y, brass(41, 2.8, 1500) * 0.4, 0); place(y, choir([53, 57, 60, 65], 3.0, 0.2, ("o", "a")), 0.2); place(y, taiko(55, 1.0), 0.2); place(y, bell(mtof(77), 2.0, 0.8) * 0.3, 0.6); S["level"] = wide(y, 1.8, 0.4)
y = blank(0.9); [place(y, mix(clang(1300, 0.2, 0.3), beep(84, 0.12, "square", 0.15)), i * 0.22) for i in range(3)]; S["warn"] = y
y = blank(0.1); place(y, wood(1900, 0.05) * 0.6, 0); S["tick"] = y
y = blank(0.5); [place(y, bell(mtof(m), 0.25, 1.4) * 0.3, i * 0.045) for i, m in enumerate((84, 88, 91, 96))]; S["combo"] = y
y = blank(1.0); place(y, bell(mtof(79), 0.6, 0.9) * 0.3, 0); place(y, bell(mtof(86), 0.6, 0.9) * 0.22, 0.12); S["hint"] = verb(y, 0.7, 0.35)
y = blank(2.0); place(y, brass(47, 0.5, 1400) * 0.4, 0); place(y, brass(46, 0.5, 1300) * 0.4, 0.35); place(y, brass(45, 1.0, 1200) * 0.45, 0.7); place(y, taiko(50, 0.9), 0.7); S["fail"] = wide(y, 1.2, 0.35)

src = open(os.path.join(HERE, "..", "src", "umbra", "sound.ts"), encoding="utf-8").read()
arr = src[src.index("export const UMBRA_SFX = ["): src.index("] as const;")]
names = re.findall(r'"([a-z0-9_]+)"', arr)
missing = [n for n in names if n not in S]
assert not missing, missing
gear = open(os.path.join(HERE, "..", "src", "umbra", "gear.ts"), encoding="utf-8").read()
gear_sfx = re.findall(r'sfx: "([a-z0-9_]+)"', gear)
assert gear_sfx and all(g in names for g in gear_sfx), gear_sfx
only = sys.argv[2:]  # optional: just these names
for n in names:
    if not only or n in only: write(n, S[n])
print("done:", len(names), "sounds")
