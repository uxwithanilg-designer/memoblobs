"""Grinjack: Backrooms Chase sound effects, synthesised from scratch (numpy + scipy; no samples, all original): carpet,
concrete and puddle footsteps, breath, hurts and heals; every pickup and power-up (coins, batteries, almond water,
hearts, rocket shoes, ghost mode, radar, shield, magnet, double coins, time stop, bomb crates); fragments, fuses, the
power coming back on, cages, checkpoints, the exit door, the elevator and its ding; the eight light guns (flashlight
pistol, strobe, long beam, prism, arc lantern, flare, laser pen, sunball) with hits, pops and blasts; every bomb
(flashbang, glow grenade, music-box decoy, freeze, ward, nova); the creatures (hounds, moths, balloons, smilers,
crawlers, mannequins); Grinjack himself (his spring, his crank, his laugh, his music box, the stinger when he spots
you, the dizzy stun, the roar) and his boss fight; the heartbeat, the floor, stage and level fanfares and the menu
sounds. The hum of the lamps is made live in the game (src/grin/game.ts); the music is played live too
(src/grin/music.ts).

The big sounds are stereo: a centred dry hit with a different reverb tail in each ear, so they open up wide like a
surround mix. The game pans every sound by where it happens around you.

usage: python scripts/gen_grin_audio.py [out-dir] [names...]   (default: public/audio/arcade)
  Files: sfx_grin_<name>.mp3. Needs ffmpeg on PATH or the imageio-ffmpeg package.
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
RNG = np.random.default_rng(20261218)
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
    tmp = os.path.join(tempfile.gettempdir(), f"grin_{name}.wav")
    with wave.open(tmp, "wb") as w:
        w.setnchannels(ch); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    dst = os.path.join(OUT, f"sfx_grin_{name}.mp3")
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


def chirp(f, d=0.08):
    return sweep(f, f * 1.5, d, "sine") * env(d, 0.003, d * 0.4)


# ---------------------------------------------------------------- menu
y = blank(0.07); place(y, wood(1500, 0.05) * 0.6, 0); place(y, burst(0.015, 2000, 8000, 0.0005, 0.004) * 0.25, 0); S["tap"] = y
y = blank(0.5); place(y, whoosh(0.3, 380, 2000, 0.6), 0); place(y, mbox(mtof(88), 0.3) * 0.2, 0.08); S["open"] = y
y = blank(0.8); [place(y, bell(mtof(88 + (i % 3) * 3), 0.25, 1.2) * 0.3, i * 0.05) for i in range(6)]; place(y, metal(900, 0.15) * 0.25, 0); S["buy"] = y
y = blank(0.5); place(y, metal(380, 0.25) * 0.35, 0); place(y, burst(0.03, 1000, 6000, 0.0005, 0.008) * 0.5, 0); place(y, burst(0.02, 400, 2000, 0.0005, 0.01) * 0.6, 0.11); S["equip"] = y
S["upgrade"] = verb(tune([72, 76, 79, 84, 88, 91], 0.05, 0.35, 0.5), 0.4, 0.2)
y = blank(1.6); place(y, tune([69, 72, 76, 81, 79, 76], 0.09, 0.6, 0.4), 0); place(y, whoosh(0.9, 2400, 300, 0.5), 0.45); place(y, thud(90, 35, 0.5) * 0.7, 1.0)
S["start"] = wide(y, 1.0, 0.3)
S["whoosh"] = whoosh(0.34, 260, 1700, 0.8)
y = blank(0.35); place(y, bell(mtof(88), 0.3, 1.3) * 0.5, 0); place(y, bell(mtof(95), 0.3, 1.3) * 0.45, 0.055); S["coin"] = y

# ---------------------------------------------------------------- you
S["step"] = mix(filt(noise(0.11), "lp", 700) * env(0.11, 0.004, 0.03) * 0.8, thud(85, 45, 0.08) * 0.5)
S["step_hard"] = mix(burst(0.06, 700, 4200, 0.001, 0.012) * 0.8, thud(110, 60, 0.06) * 0.5, burst(0.02, 3000, 8000, 0.0005, 0.003) * 0.2)
y = blank(0.3); place(y, burst(0.2, 500, 3200, 0.004, 0.05) * 0.8, 0)
for i in range(4): place(y, sweep(500 + RNG.random() * 600, 1400 + RNG.random() * 800, 0.03) * env(0.03, 0.002, 0.01) * 0.2, 0.03 + RNG.random() * 0.15)
S["step_water"] = y
y = blank(1.6); place(y, filt(noise(0.7), "bp", (300, 1800)) * adsr(0.7, 0.2, 0.3, 0.6, 0.3) * 0.6, 0); place(y, filt(noise(0.6), "bp", (400, 2200)) * adsr(0.6, 0.15, 0.3, 0.5, 0.25) * 0.5, 0.8)
S["breath"] = y
y = blank(0.5); place(y, thud(140, 50, 0.2), 0); place(y, voice((220, 200, 150), ["u", "a"], 0.28, 0.12, 4, 0.02, 0.9) * 0.6, 0.01); place(y, burst(0.05, 600, 3000, 0.001, 0.015) * 0.4, 0)
S["hurt"] = verb(y, 0.3, 0.12)
y = blank(0.9); place(y, sweep(220, 160, 0.12) * env(0.12, 0.01, 0.05) * 0.5, 0); place(y, sweep(240, 170, 0.12) * env(0.12, 0.01, 0.05) * 0.4, 0.14); place(y, tune([79, 83, 86, 91], 0.06, 0.4, 0.35), 0.25)
S["heal"] = verb(y, 0.5, 0.2)
y = blank(0.7); place(y, burst(0.02, 1000, 6000, 0.0003, 0.004) * 0.6, 0); place(y, filt(sweep(300, 1900, 0.4, "square"), "lp", 3000) * env(0.4, 0.01, 0.2) * 0.3, 0.02); place(y, bell(mtof(91), 0.3, 1.2) * 0.3, 0.3)
S["battery"] = y
y = blank(1.2); place(y, lubdub(0.6), 0); place(y, tune([76, 81, 85, 88], 0.07, 0.6, 0.35), 0.1); place(y, shimmer(0.6, 93, 8, 0.12), 0.3)
S["heart"] = verb(y, 0.6, 0.25)
y = blank(1.2); place(y, tune([72, 79, 84, 88, 91, 96], 0.045, 0.5, 0.35), 0); place(y, whoosh(0.6, 400, 3600, 0.4), 0)
S["power"] = wide(y, 0.7, 0.25)
y = blank(1.0); place(y, whoosh(0.4, 600, 3800, 0.5), 0); [place(y, bell(mtof(m), 0.7, 1.0) * 0.25, 0.1) for m in (79, 84, 88)]; place(y, metal(1200, 0.4) * 0.15, 0.1)
S["shield"] = verb(y, 0.6, 0.25)
t = tt(0.8); S["magnet"] = verb(sweep(140, 420, 0.8, "saw") * (0.6 + 0.4 * np.sin(2 * np.pi * 14 * t)) * adsr(0.8, 0.05, 0.3, 0.7, 0.2) * 0.25 + filt(noise(0.8), "bp", (300, 1200)) * adsr(0.8, 0.1, 0.3, 0.5, 0.2) * 0.2, 0.4, 0.2)
y = blank(1.3); place(y, whoosh(1.0, 2600, 300, 0.6), 0); [place(y, sweep(mtof(m), mtof(m) * 0.8, 1.0) * adsr(1.0, 0.1, 0.4, 0.6, 0.3) * 0.12, 0) for m in (76, 76.3, 83)]
S["ghost"] = wide(y, 1.0, 0.35)
y = blank(1.4); place(y, sweep(1250, 1180, 0.5) * env(0.5, 0.002, 0.15) * 0.6, 0); place(y, sweep(1250, 1180, 0.5) * env(0.5, 0.002, 0.15) * 0.35, 0.5)
S["radar"] = verb(y, 0.9, 0.35)
y = blank(1.0); [place(y, bell(mtof(m), 0.3, 1.3) * 0.32, i * 0.06) for i, m in enumerate((84, 88, 91, 96, 100))]; S["double"] = verb(y, 0.4, 0.2)
y = blank(1.5); [place(y, wood(2000 if i % 2 else 1500, 0.05) * 0.5, i * 0.12) for i in range(4)]; place(y, sweep(1600, 120, 0.9, "sine") * env(0.9, 0.02, 0.5) * 0.35, 0.45); place(y, whoosh(0.8, 3000, 200, 0.5), 0.45)
S["stop"] = wide(y, 1.2, 0.35)
y = blank(0.6); place(y, wood(320, 0.15) * 0.8, 0); place(y, burst(0.12, 300, 2600, 0.001, 0.04) * 0.6, 0); [place(y, wood(900 + RNG.random() * 800, 0.04) * 0.3, 0.06 + i * 0.05) for i in range(4)]
S["crate"] = y

# ---------------------------------------------------------------- the floor: fragments, fuses, cages, the exit and the elevator
y = blank(1.2); [place(y, bell(mtof(m), 0.7, 1.5) * 0.35, i * 0.07) for i, m in enumerate((88, 95, 100))]; place(y, shimmer(0.6, 96, 10, 0.12), 0.15)
S["fragment"] = verb(y, 0.8, 0.3)
y = blank(2.6); place(y, tune([76, 79, 83, 88, 91, 95, 100], 0.06, 0.7, 0.35), 0); [place(y, brass(m, 1.3, 3000) * 0.28, 0.42) for m in (64, 71, 76, 80)]; place(y, shimmer(1.2, 96, 14, 0.14), 0.5); place(y, thud(110, 40, 0.5) * 0.6, 0.42)
S["fragment_all"] = wide(y, 1.2, 0.3)
y = blank(0.8); place(y, metal(300, 0.3) * 0.5, 0); place(y, burst(0.05, 800, 5000, 0.0005, 0.01) * 0.6, 0); place(y, filt(tone(120, 0.5, "saw"), "bp", (200, 1600)) * adsr(0.5, 0.01, 0.2, 0.5, 0.2) * 0.3, 0.08)
S["fuse"] = verb(y, 0.4, 0.2)
y = blank(3.0); place(y, thud(80, 30, 0.6) * 1.0, 0); place(y, metal(140, 0.6) * 0.5, 0)
place(y, filt(sweep(40, 120, 1.6, "saw"), "lp", 900) * adsr(1.6, 0.4, 0.5, 0.8, 0.4) * 0.5, 0.2)
for i in range(6): place(y, mix(burst(0.04, 1500, 7000, 0.0005, 0.01) * 0.35, bell(mtof(96 - i), 0.3, 1) * 0.12), 0.5 + i * 0.18 + RNG.random() * 0.05)
S["power_on"] = wide(y, 1.4, 0.35)
y = blank(1.1); place(y, metal(260, 0.5) * 0.7, 0); place(y, burst(0.05, 600, 4000, 0.0005, 0.015) * 0.6, 0); place(y, filt(sweep(180, 120, 0.6, "saw"), "bp", (300, 2400)) * (0.6 + 0.4 * np.sin(2 * np.pi * 23 * tt(0.6))) * adsr(0.6, 0.05, 0.2, 0.6, 0.2) * 0.25, 0.25)
S["cage_open"] = verb(y, 0.5, 0.2)
y = blank(1.4); place(y, voice((380, 520, 460), ["ae", "i"], 0.45, 0.06, 6, 0.03, 1.15) * 0.45, 0); place(y, tune([79, 84, 88, 91], 0.07, 0.6, 0.35), 0.35)
S["rescued"] = verb(y, 0.6, 0.25)
y = blank(0.8); place(y, bell(mtof(84), 0.5, 1.2) * 0.45, 0); place(y, bell(mtof(91), 0.5, 1.2) * 0.4, 0.08); S["checkpoint"] = verb(y, 0.5, 0.25)
y = blank(2.0); place(y, metal(180, 0.6) * 0.6, 0); place(y, thud(90, 40, 0.4) * 0.7, 0); place(y, ratchet(0.35, 5, 1400), 0.05); place(y, tune([72, 76, 79, 84], 0.09, 0.8, 0.4), 0.35); place(y, whoosh(0.9, 300, 1600, 0.35), 0.4)
S["exit_open"] = wide(y, 1.1, 0.3)
y = blank(1.6); place(y, whoosh(1.2, 300, 3000, 0.7), 0); place(y, shimmer(0.8, 91, 10, 0.12), 0.3); S["exit_enter"] = wide(y, 1.0, 0.3)
t = tt(1.4); y = filt(tone(55, 1.4, "saw"), "lp", 300) * 0.4 + filt(noise(1.4), "lp", 200) * 0.5
S["elevator"] = verb(y * adsr(1.4, 0.2, 0.4, 0.8, 0.3) * (1 + 0.1 * np.sin(2 * np.pi * 3 * t)), 0.5, 0.2)
y = blank(1.6); place(y, bell(mtof(88), 1.2, 0.9) * 0.5, 0); place(y, bell(mtof(84), 1.2, 0.9) * 0.45, 0.3); S["ding"] = verb(y, 0.8, 0.3)
y = blank(2.2); place(y, thud(120, 30, 0.8) * 1.0, 0)
[place(y, brass(m, 1.0, 3600) * 0.3, 0) for m in (48, 49, 55, 61)]; place(y, sweep(2400, 900, 0.9, "saw") * env(0.9, 0.005, 0.4) * 0.15, 0.02)
place(y, tune([84, 83, 82, 81, 80], 0.08, 0.4, 0.3, 1.6), 0.5)
S["caught"] = wide(y, 1.2, 0.35)
y = blank(1.4); place(y, whoosh(0.8, 200, 2600, 0.6)[::-1], 0); place(y, tune([72, 76, 79], 0.1, 0.6, 0.3), 0.6); S["respawn"] = verb(y, 0.6, 0.25)
y = blank(0.6); place(y, beep(79, 0.14, "square", 0.3), 0); place(y, beep(74, 0.2, "square", 0.3), 0.18); S["low_battery"] = y
y = blank(0.12); place(y, wood(2600, 0.04) * 0.5, 0); place(y, burst(0.02, 400, 1500, 0.0005, 0.006) * 0.3, 0.02); S["empty"] = y

# ---------------------------------------------------------------- the light guns
S["flash"] = mix(zap(1700, 520, 0.14, "sine", 0.6), burst(0.03, 2000, 9000, 0.0005, 0.006) * 0.25, whoosh(0.12, 3000, 1200, 0.2))
S["strobe"] = mix(zap(2300, 1300, 0.07, "square", 0.35), burst(0.02, 3000, 10000, 0.0003, 0.004) * 0.2)
t = tt(0.4); y = filt(sweep(900, 700, 0.4, "saw") * (0.7 + 0.3 * np.sin(2 * np.pi * 40 * t)), "lp", 5000) * adsr(0.4, 0.01, 0.1, 0.8, 0.12) * 0.45; place(y, zap(2600, 1800, 0.08, "sine", 0.3), 0)
S["beam"] = verb(y, 0.3, 0.15)
y = blank(0.3); [place(y, zap(f, f * 0.4, 0.16, "tri", 0.35), i * 0.012) for i, f in enumerate((1500, 1900, 2400))]; S["prism"] = verb(y, 0.3, 0.15)
y = blank(0.4); place(y, zap(2600, 600, 0.2, "saw", 0.4), 0)
for i in range(7): place(y, burst(0.02, 2000, 9000, 0.0003, 0.004) * 0.5, RNG.random() * 0.25)
S["arc"] = verb(y, 0.3, 0.15)
y = blank(0.9); place(y, thud(220, 90, 0.12) * 0.8, 0); place(y, burst(0.05, 600, 4000, 0.001, 0.02) * 0.6, 0); place(y, filt(noise(0.7), "bp", (2000, 7000)) * adsr(0.7, 0.02, 0.3, 0.4, 0.3) * 0.25, 0.04)
S["flare"] = verb(y, 0.4, 0.2)
S["laser"] = mix(zap(3600, 2400, 0.06, "sine", 0.4), burst(0.01, 5000, 12000, 0.0003, 0.002) * 0.2)
y = blank(1.0); place(y, sweep(200, 900, 0.25, "saw") * env(0.25, 0.08, 0.2) * 0.25, 0); place(y, thud(160, 60, 0.3) * 0.7, 0.22); place(y, whoosh(0.6, 2200, 500, 0.6), 0.22); place(y, shimmer(0.4, 91, 6, 0.1), 0.25)
S["sun"] = wide(y, 0.8, 0.28)
S["hit"] = mix(burst(0.05, 1500, 7000, 0.0005, 0.012) * 0.6, sweep(1200, 400, 0.06) * env(0.06, 0.001, 0.02) * 0.3)
y = blank(0.4); place(y, sweep(900, 180, 0.12) * env(0.12, 0.001, 0.05) * 0.7, 0); place(y, burst(0.03, 1500, 8000, 0.0005, 0.006) * 0.5, 0); place(y, shimmer(0.2, 96, 4, 0.1), 0.03)
S["pop"] = y
S["boom"] = wide(explosion(1.0, 70, 2800), 0.9, 0.3)
y = explosion(1.8, 55, 3200); place(y, explosion(1.0, 80, 2400) * 0.5, 0.25); S["boom_big"] = wide(y, 1.4, 0.35)

# ---------------------------------------------------------------- the bombs
S["throw"] = mix(whoosh(0.3, 600, 2600, 0.7), burst(0.02, 800, 3000, 0.001, 0.006) * 0.3)
y = blank(2.2); place(y, explosion(0.6, 90, 6000) * 0.9, 0); place(y, tone(3400, 1.8, "sine") * env(1.8, 0.01, 0.6) * 0.18, 0.02); place(y, tone(3460, 1.8, "sine") * env(1.8, 0.01, 0.6) * 0.12, 0.02)
S["flashbang"] = wide(y, 1.0, 0.3)
y = blank(1.6); place(y, thud(100, 40, 0.4) * 0.9, 0); place(y, filt(noise(1.4), "bp", (300, 3000)) * adsr(1.4, 0.05, 0.6, 0.4, 0.5) * 0.4, 0.02)
for i in range(10): place(y, burst(0.02, 1500, 6000, 0.0005, 0.004) * 0.3, 0.1 + RNG.random() * 1.2)
S["glow"] = wide(y, 1.0, 0.3)
S["decoy"] = verb(tune([81, 84, 88, 86, 84, 81, 79, 81], 0.15, 0.6, 0.45), 0.6, 0.3)
y = blank(1.6); place(y, sweep(2400, 600, 0.5, "tri") * env(0.5, 0.005, 0.25) * 0.3, 0)
for i in range(14): place(y, bell(mtof(96 + RNG.integers(0, 10)), 0.25, 1.4) * 0.12, RNG.random() * 0.9)
place(y, burst(0.3, 3000, 10000, 0.005, 0.08) * 0.3, 0)
S["freeze"] = wide(y, 1.0, 0.32)
t = tt(1.0); y = blank(1.2); place(y, sweep(90, 60, 1.0, "saw") * (0.5 + 0.5 * np.sin(2 * np.pi * 9 * t)) * adsr(1.0, 0.02, 0.4, 0.5, 0.3) * 0.3, 0); place(y, zap(1800, 300, 0.4, "saw", 0.3), 0); place(y, thud(130, 40, 0.4) * 0.7, 0)
S["ward"] = verb(filt(y, "lp", 6000), 0.6, 0.25)
y = blank(3.0); place(y, sweep(120, 1800, 0.7, "saw") * env(0.7, 0.6, 0.2) * 0.18, 0); place(y, explosion(2.0, 50, 4000) * 1.0, 0.65); place(y, shimmer(1.2, 91, 14, 0.18), 0.8)
S["nova"] = wide(y, 1.6, 0.35)

# ---------------------------------------------------------------- the creatures
y = blank(0.9); place(y, voice((130, 170, 110), ["a", "o", "u"], 0.5, 0.25, 9, 0.08, 0.75) * 0.6, 0); place(y, filt(noise(0.5), "bp", (200, 1200)) * env(0.5, 0.02, 0.2) * 0.4, 0)
place(y, voice((180, 220, 150), ["a", "u"], 0.22, 0.2, 9, 0.06, 0.8) * 0.6, 0.55); S["hound"] = verb(y, 0.5, 0.2)
y = blank(0.4); place(y, burst(0.04, 800, 5000, 0.0005, 0.008) * 0.8, 0); place(y, thud(160, 70, 0.12) * 0.6, 0.01); place(y, burst(0.03, 600, 4000, 0.0005, 0.008) * 0.5, 0.07)
S["bite"] = y
t = tt(0.8); S["moth"] = filt(noise(0.8), "bp", (300, 2200)) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 34 * t))) * adsr(0.8, 0.1, 0.3, 0.6, 0.3) * 0.5
t = tt(0.6); S["balloon"] = verb(sweep(520, 760, 0.6) * (1 + 0.05 * np.sin(2 * np.pi * 18 * t)) * adsr(0.6, 0.05, 0.2, 0.6, 0.2) * 0.35 + filt(noise(0.6), "bp", (1500, 4000)) * adsr(0.6, 0.05, 0.2, 0.3, 0.2) * 0.1, 0.3, 0.15)
y = blank(0.9); place(y, burst(0.05, 300, 9000, 0.0003, 0.012) * 1.0, 0); place(y, thud(300, 80, 0.08) * 0.5, 0)
for i in range(8): place(y, bell(mtof(88 + RNG.integers(0, 12)), 0.2, 1) * 0.08, 0.05 + RNG.random() * 0.4)
S["balloon_pop"] = verb(y, 0.4, 0.2)
y = blank(1.6); [place(y, voice((640 + i * 40, 720 + i * 30, 600), ["i", "e"], 0.18, 0.35, 11, 0.06, 1.3) * 0.35, i * 0.2) for i in range(5)]
S["smiler"] = wide(filt(y, "hp", 300), 1.2, 0.45)
y = blank(0.9)
for i in range(18): place(y, mix(burst(0.012, 1800, 7000, 0.0003, 0.003) * 0.5, wood(1200 + RNG.random() * 1500, 0.02) * 0.3), i * 0.045 + RNG.random() * 0.02)
S["crawler"] = verb(y, 0.4, 0.2)
y = blank(0.7); t = tt(0.4); place(y, filt(sweep(160, 110, 0.4, "saw"), "bp", (400, 3000)) * (0.5 + 0.5 * np.sin(2 * np.pi * 31 * t)) * adsr(0.4, 0.02, 0.1, 0.7, 0.1) * 0.3, 0); place(y, wood(700, 0.1) * 0.7, 0.42)
S["mannequin"] = verb(y, 0.5, 0.25)

# ---------------------------------------------------------------- Grinjack
y = blank(0.6); place(y, spring(0.55, 120) * 0.6, 0); place(y, thud(140, 60, 0.15) * 0.4, 0); S["boing"] = y
S["crank"] = verb(ratchet(1.1, 14, 2000, 0.8), 0.4, 0.2)
y = blank(2.0)
for i in range(6): place(y, voice((300 - i * 18, 340 - i * 20, 260 - i * 16), ["a", "ae"], 0.2, 0.08, 6, 0.04, 1.05) * (0.6 - i * 0.05), i * 0.2)
place(y, tune([88, 87, 86], 0.18, 0.4, 0.2), 1.1)
S["laugh"] = wide(y, 1.2, 0.4)
y = blank(2.0); place(y, thud(100, 30, 0.6) * 0.9, 0); [place(y, brass(m, 0.9, 3800) * 0.3, 0) for m in (50, 56, 62, 63)]
place(y, sweep(1800, 3200, 0.6, "saw") * env(0.6, 0.01, 0.3) * 0.12, 0.02); place(y, sweep(1900, 3300, 0.6, "saw") * env(0.6, 0.01, 0.3) * 0.1, 0.02)
S["spot"] = wide(y, 1.2, 0.35)
S["jingle"] = verb(tune([76, 79, 81, 79, 76, 74, 76, None, 71, 74, 76], 0.16, 0.7, 0.45), 1.0, 0.4)
y = blank(1.6)
for i in range(6): place(y, chirp(2200 + (i % 3) * 300, 0.07) * 0.3, 0.1 + i * 0.18)
place(y, spring(0.8, 70) * 0.4, 0); place(y, slide(1200, 500, 0.8, 0.25), 0.4)
S["stun"] = verb(y, 0.5, 0.25)
y = blank(1.8); place(y, voice((120, 150, 90), ["o", "a", "u"], 1.3, 0.35, 7, 0.08, 0.7) * 0.7, 0); place(y, filt(noise(1.3), "lp", 800) * adsr(1.3, 0.05, 0.5, 0.5, 0.4) * 0.5, 0)
S["roar"] = wide(y, 1.2, 0.35)
S["heartbeat"] = lubdub(1.0)

# ---------------------------------------------------------------- the boss
y = blank(4.0); place(y, ratchet(1.2, 16, 1800, 0.7), 0); place(y, spring(0.9, 80) * 0.8, 1.2); place(y, thud(90, 25, 0.9) * 1.0, 1.2)
[place(y, brass(m, 1.8, 3600) * 0.3, 1.25) for m in (45, 52, 57, 60, 63)]; place(y, S["laugh"].mean(axis=0) * 0.6, 1.9)
S["boss_intro"] = wide(y, 1.6, 0.35)
y = explosion(1.2, 45, 2400); place(y, metal(110, 0.8) * 0.5, 0); place(y, spring(0.5, 60) * 0.5, 0); S["boss_slam"] = wide(y, 1.2, 0.35)
y = blank(0.7); place(y, spring(0.4, 160) * 0.5, 0); place(y, whoosh(0.5, 400, 2400, 0.6), 0.05); S["boss_throw"] = y
y = blank(0.4); place(y, metal(520, 0.3) * 0.5, 0); place(y, wood(800, 0.08) * 0.5, 0); place(y, burst(0.03, 2000, 8000, 0.0005, 0.006) * 0.3, 0); S["boss_hit"] = y
y = blank(2.2); place(y, ratchet(0.7, 14, 2400, 0.5), 0); place(y, S["roar"].mean(axis=0)[: n_(1.5)] * 0.7, 0.6); S["boss_phase"] = wide(y, 1.2, 0.35)
y = blank(4.2); place(y, slide(900, 120, 1.4, 0.35), 0); place(y, spring(1.2, 50) * 0.5, 0.1); place(y, tune([79, 76, 74, 72, 71, 69], 0.16, 0.8, 0.35, 2.0), 0.4)
place(y, thud(100, 30, 0.6), 1.5); [place(y, brass(m, 1.6, 3800) * 0.28, 2.1) for m in (72, 76, 79, 84)]; place(y, shimmer(1.4, 91, 14, 0.15), 2.2)
S["boss_down"] = wide(y, 1.5, 0.32)

# ---------------------------------------------------------------- floors, stages and levels
y = blank(2.2); place(y, filt(tone(55, 1.8, "saw"), "lp", 220) * adsr(1.8, 0.4, 0.6, 0.6, 0.6) * 0.5, 0); place(y, tune([69, 72, 76, 74, 72], 0.14, 0.7, 0.4), 0.3)
S["floor_start"] = wide(y, 1.2, 0.35)
y = blank(1.8); place(y, tune([72, 76, 79, 84, 88], 0.07, 0.7, 0.4), 0); [place(y, bell(mtof(m), 1.0, 1.1) * 0.22, 0.35) for m in (72, 79, 84)]; place(y, shimmer(0.6, 91, 8, 0.12), 0.4)
S["floor_clear"] = wide(y, 1.0, 0.3)
y = blank(3.4); place(y, tune([67, 72, 76, 79, 84], 0.07, 0.6, 0.4), 0); [place(y, brass(m, 1.6, 3400) * 0.3, 0.38) for m in (60, 67, 72, 76, 79)]; place(y, thud(110, 40, 0.5) * 0.8, 0.38)
place(y, shimmer(1.2, 91, 14, 0.15), 0.5); place(y, bell(mtof(88), 1.2, 0.9) * 0.3, 2.0); place(y, bell(mtof(84), 1.2, 0.9) * 0.28, 2.3)
S["stage_clear"] = wide(y, 1.3, 0.32)
y = blank(3.0); place(y, filt(noise(2.6), "lp", 300) * adsr(2.6, 0.6, 0.8, 0.6, 0.8) * 0.6, 0); place(y, filt(tone(41, 2.6, "saw"), "lp", 180) * adsr(2.6, 0.5, 0.8, 0.7, 0.8) * 0.45, 0)
place(y, tune([64, 67, 71, 72, 71, 67], 0.2, 0.9, 0.35), 0.5)
S["level"] = wide(y, 1.4, 0.4)
y = blank(0.8); [place(y, mix(marimba(mtof(84), 0.18) * 0.5, tone(mtof(84), 0.12, "square") * env(0.12, 0.003, 0.05) * 0.15), i * 0.2) for i in range(3)]; S["warn"] = y
y = blank(0.1); place(y, wood(1800, 0.05) * 0.6, 0); S["tick"] = y
y = blank(0.4); [place(y, mbox(mtof(m), 0.2) * 0.35, i * 0.045) for i, m in enumerate((84, 88, 91, 96))]; S["combo"] = y
y = blank(1.0); place(y, sweep(1500, 1440, 0.5) * env(0.5, 0.002, 0.2) * 0.4, 0); place(y, mbox(mtof(91), 0.4) * 0.3, 0.12); S["hint"] = verb(y, 0.7, 0.3)

src = open(os.path.join(HERE, "..", "src", "grin", "sound.ts"), encoding="utf-8").read()
arr = src[src.index("export const GRIN_SFX = ["): src.index("] as const;")]
names = re.findall(r'"([a-z0-9_]+)"', arr)
missing = [n for n in names if n not in S]
assert not missing, missing
gear = open(os.path.join(HERE, "..", "src", "grin", "gear.ts"), encoding="utf-8").read()
gun_sfx = re.findall(r'sfx: "([a-z0-9_]+)"', gear)
assert gun_sfx and all(g in names for g in gun_sfx), gun_sfx
only = sys.argv[2:]  # optional: just these names
for n in names:
    if not only or n in only: write(n, S[n])
print("done:", len(names), "sounds")
