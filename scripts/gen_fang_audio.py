"""Sunfang Run sound effects, synthesised from scratch (numpy + scipy; no samples, all original): footsteps on temple
stone, jumps, landings, slides, lane swishes, corner turns, stumbles and long falls, splashes, whooshes, mine-cart rails,
the zip-line whirr, wing flaps, creaking rope bridges and crumbling floors; swinging blades, saws, fire jets, slamming
stone gates, rolling boulders and darts; the wrist guns from the spark pistol to the storm minigun, hits, shattering
stone, squawking flyers, bombs (clay, fire, frost, thunder, cluster, smoke), throws and crates; powers; coins, gems,
hearts and rings; the Sunfang's roar, stomps, growl and the heartbeat when it is close; boss horns, hits, beams, slams,
falling rocks, lightning, waves, summons and screeches; shrine chimes, stage fanfares, the caught sting, revives, near
misses, combos and the new-world swell. The music is played live in the game (src/fang/music.ts).

usage: python scripts/gen_fang_audio.py [out-dir] [names...]      (default: public/audio/arcade, all sounds)
  Files: sfx_fang_<name>.mp3 (mono; the game pans and spaces them). Needs ffmpeg on PATH or the imageio-ffmpeg package.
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


def steel(f, d):
    """a steel pan note: a fundamental with a bright octave and a soft twelfth"""
    t = tt(d)
    return (np.sin(2 * np.pi * f * t) + 0.45 * np.sin(2 * np.pi * f * 2.01 * t) * np.exp(-t / (d * 0.3)) + 0.2 * np.sin(2 * np.pi * f * 3.98 * t) * np.exp(-t / (d * 0.12))) * env(d, 0.003, d * 0.45)


def kalimba(f, d):
    t = tt(d)
    return (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t / 0.03)) * env(d, 0.002, d * 0.35)


def uke(m, d):
    """a nylon string: a plucked saw/triangle that darkens fast"""
    f = mtof(m)
    y = sweep(f, f, d, "tri", "lin") * 0.7 + sweep(f * 2.003, f * 2.003, d, "saw", "lin") * 0.3
    t = tt(d)
    lp = filt(y, "lp", 2600) * np.exp(-t / (d * 0.25)) + filt(y, "lp", 900) * np.exp(-t / (d * 0.5)) * 0.6
    return lp * env(d, 0.002, d * 0.5)


def strum(ms, d, gap=0.016, g=0.35):
    y = blank(d + gap * len(ms))
    for i, m in enumerate(ms): place(y, uke(m, d) * g, i * gap)
    return y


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
    tmp = os.path.join(tempfile.gettempdir(), f"fang_{name}.wav")
    with wave.open(tmp, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    dst = os.path.join(OUT, f"sfx_fang_{name}.mp3")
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
    for i, m in enumerate(ms):
        v = synth(m, d) if kind == "synth" else bell(mtof(m), d, 1.2) if kind == "bell" else steel(mtof(m), d) if kind == "steel" else kalimba(mtof(m), d) if kind == "kalimba" else uke(m, d)
        place(y, v * g, i * step)
    return y


def drop(f0, f1, d, g=1.0):
    """a water drop / bubble pop: a quick rising sine blip"""
    return sweep(f0, f1, d) * env(d, 0.001, d * 0.4) * g


def voice(f0, d, vib=6, formant=(700, 1200), shape=1.0):
    """a small cartoon voice (the Snatchers): a buzzy tone through two formant bands"""
    t = tt(d)
    f = f0 * (1 + 0.04 * np.sin(2 * np.pi * vib * t)) * (1 + shape * 0.25 * np.sin(np.pi * t / d))
    ph = 2 * np.pi * np.cumsum(f) / SR
    src = 2 * ((ph / (2 * np.pi)) % 1) - 1
    y = filt(src, "bp", (formant[0] * 0.7, formant[0] * 1.3)) + filt(src, "bp", (formant[1] * 0.8, formant[1] * 1.25)) * 0.6
    return y * adsr(d, 0.02, 0.12, 0.8, d * 0.3)


def splashy(d, lo=300, hi=3500, drops=6):
    y = blank(d + 0.2)
    place(y, filt(noise(d), "bp", (lo, hi)) * env(d, 0.004, d * 0.3), 0)
    for _ in range(drops): place(y, drop(900 + RNG.random() * 900, 1800 + RNG.random() * 1200, 0.05, 0.3), 0.04 + RNG.random() * d * 0.6)
    return y


def wood(f, d, g=1.0):
    """a wooden knock: a few low resonant modes with a short, woody noise click"""
    t = tt(d)
    modes = sum(a * np.sin(2 * np.pi * f * r * t + RNG.random() * 6) * np.exp(-t / (d * k)) for r, a, k in ((1, 1, 0.28), (2.31, 0.55, 0.16), (3.9, 0.3, 0.09), (5.6, 0.18, 0.05)))
    click = filt(noise(d), "bp", (f * 2, f * 8)) * env(d, 0.0008, 0.012)
    return (modes * 0.7 + click * 0.6) * g


def crack(d, lo=600, hi=5000, n=7):
    """splintering: a cluster of sharp noise snaps"""
    y = blank(d)
    for _ in range(n): place(y, burst(0.03 + RNG.random() * 0.03, lo, hi, 0.0004, 0.01 + RNG.random() * 0.015) * (0.4 + RNG.random() * 0.6), RNG.random() * d * 0.55)
    return y


def shatter(d, base=2600, n=18, bright=1.0):
    """glass or ice breaking: many little bell shards scattered over a hiss"""
    y = blank(d)
    place(y, filt(noise(d), "hp", 3000 * bright) * env(d, 0.002, d * 0.22) * 0.6, 0)
    place(y, burst(0.05, 1500, 9000, 0.0003, 0.02), 0, 0.8)
    for _ in range(n): place(y, bell(base * (0.8 + RNG.random() * 1.6), 0.18 + RNG.random() * 0.25, 1.3 * bright) * (0.06 + RNG.random() * 0.1), RNG.random() * d * 0.5)
    return y


def chirp(f0, f1, d, wob=9, form=(1800, 3600)):
    """a bird call: a quick whistled glide with a trill through two bright formants"""
    t = tt(d)
    f = f0 * (f1 / f0) ** (t / d) * (1 + 0.05 * np.sin(2 * np.pi * wob * t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    src = np.sin(ph) * 0.7 + (2 * ((ph / (2 * np.pi)) % 1) - 1) * 0.3
    y = src * 0.6 + filt(src, "bp", (form[0] * 0.7, form[0] * 1.3)) * 0.5 + filt(src, "bp", (form[1] * 0.8, form[1] * 1.2)) * 0.3
    return y * adsr(d, 0.01, 0.1, 0.85, d * 0.35)


def crowd(n, d, lo=380, hi=900, form=(800, 1900), dur=(0.3, 0.6)):
    y = blank(d)
    for _ in range(n): place(y, voice(lo + RNG.random() * (hi - lo), dur[0] + RNG.random() * (dur[1] - dur[0]), 7, (form[0] + RNG.random() * 300, form[1] + RNG.random() * 600), 1.0) * 0.25, RNG.random() * (d - dur[1]))
    return y


def horn(m, d, bright=1800):
    return brass(m, d, bright) + brass(m - 12, d, bright * 0.6) * 0.5



def engine(f0, f1, d, cyl=4, rough=0.3):
    """an engine rev: a pulse train at the firing rate through a growly low-pass, with a little noise"""
    t = tt(d)
    f = f0 * (f1 / f0) ** (t / d)
    ph = 2 * np.pi * np.cumsum(f) / SR
    y = np.sign(np.sin(ph)) * 0.5 + np.sin(ph * 0.5) * 0.4 + np.sin(ph * 2) * 0.2
    y = filt(y, "lp", 900) + filt(noise(d), "lp", 600) * rough * 0.3
    return y


def screech(d, f=2400, wob=13):
    """tyres sliding: a squealing band of noise with a wobbling tone in it"""
    t = tt(d)
    tone = np.sin(2 * np.pi * np.cumsum(f * (1 + 0.04 * np.sin(2 * np.pi * wob * t))) / SR)
    y = filt(noise(d), "bp", (f * 0.7, f * 1.4)) * 0.6 + tone * 0.35
    return y * adsr(d, 0.03, 0.2, 0.8, d * 0.3)


def crunch(d, g=1.0):
    """car bodywork crumpling: a deep thump, metal ringing and crackling bits"""
    y = blank(d)
    place(y, thud(150, 45, d * 0.5), 0, 1.1)
    place(y, filt(noise(d), "lp", 2200) * env(d, 0.002, d * 0.18), 0, 0.9)
    place(y, metal(310 + RNG.random() * 120, d * 0.8) * 0.25, 0.01)
    place(y, crack(d * 0.7, 900, 6000, 9) * 0.6, 0.01)
    return y * g


def shot(f=1800, d=0.16, low=180):
    y = blank(d)
    place(y, burst(d, 400, 7000, 0.0005, d * 0.18), 0, 1.0)
    place(y, thud(low * 2, low * 0.6, d * 0.6) * 0.6, 0)
    place(y, burst(0.02, f, f * 3, 0.0003, 0.006) * 0.5, 0)
    return y


def siren_wail(d, f0=650, f1=1300, rate=1.6):
    t = tt(d)
    f = f0 + (f1 - f0) * (0.5 + 0.5 * np.sin(2 * np.pi * rate * t - np.pi / 2))
    ph = 2 * np.pi * np.cumsum(f) / SR
    y = np.sign(np.sin(ph)) * 0.4 + np.sin(ph) * 0.6
    return filt(y, "lp", 3000) * adsr(d, 0.03, 0.2, 0.9, 0.1)


def gong(f, d, g=1.0):
    """a temple gong: inharmonic partials that bloom and decay slowly"""
    t = tt(d)
    y = sum(a * np.sin(2 * np.pi * f * r * t + RNG.random() * 6) * np.exp(-t / (d * k)) for r, a, k in ((1, 1, 0.55), (1.52, 0.6, 0.45), (2.03, 0.45, 0.4), (2.74, 0.35, 0.3), (3.6, 0.25, 0.22), (4.9, 0.15, 0.15)))
    return y * np.minimum(1, t / 0.02) * g


def choir(ms, d, form=(650, 1100), g=0.4):
    y = blank(d)
    for m in ms: place(y, voice(mtof(m), d, 5, form, 0.3) * g, RNG.random() * 0.03)
    return y


def chime(ms, step, d, g=0.4, bright=1.3):
    y = blank(step * len(ms) + d)
    for i, m in enumerate(ms): place(y, bell(mtof(m), d, bright) * g, i * step)
    return y


def rumble(d, cut=180, wob=3.0):
    t = tt(d)
    return filt(noise(d), "lp", cut) * (0.6 + 0.4 * np.sin(2 * np.pi * wob * t + RNG.random() * 6))


def growl_voice(f0, d, cut=900, rough=0.6):
    """a beast's growl: a low buzzy voice with a rough, flapping amplitude"""
    t = tt(d)
    f = f0 * (1 + 0.08 * np.sin(2 * np.pi * 5 * t)) * (1 - 0.25 * t / d)
    ph = 2 * np.pi * np.cumsum(f) / SR
    src = 2 * ((ph / (2 * np.pi)) % 1) - 1
    flap = 0.65 + 0.35 * np.sign(np.sin(2 * np.pi * 26 * t + np.sin(2 * np.pi * 3 * t)))
    y = filt(src, "bp", (180, cut)) * flap + filt(noise(d), "bp", (150, cut * 1.4)) * rough * 0.5
    return y * adsr(d, 0.06, 0.3, 0.85, d * 0.35)

S = {}
# ---------------------------------------------------------------- menus
y = blank(0.1); place(y, wood(820, 0.09, 0.6), 0); place(y, bell(mtof(96), 0.08, 1.0) * 0.12, 0); S["tap"] = y
y = blank(0.5); place(y, whoosh(0.34, 400, 2200, 0.6), 0); place(y, kalimba(mtof(81), 0.3) * 0.25, 0.1); S["open"] = y
S["buy"] = verb(chime([84, 88, 91, 96, 100], 0.045, 0.35, 0.3), 0.4, 0.2)
y = blank(0.5); place(y, metal(1100, 0.22) * 0.3, 0); place(y, wood(400, 0.15, 0.6), 0); place(y, metal(1600, 0.2) * 0.22, 0.08); S["equip"] = y
S["upgrade"] = verb(chime([72, 76, 79, 84, 88, 91], 0.05, 0.3, 0.32), 0.5, 0.25)
y = blank(1.6); place(y, gong(110, 1.5, 0.35), 0); place(y, thud(90, 40, 0.5), 0, 0.8); place(y, chime([67, 74, 79, 86], 0.07, 0.5, 0.25), 0.15); S["start"] = verb(y, 0.8, 0.3)
# ---------------------------------------------------------------- moving
y = blank(0.09); place(y, burst(0.06, 250, 2400, 0.0008, 0.012) * 0.6, 0); place(y, thud(150, 80, 0.06) * 0.5, 0); S["step"] = y
y = blank(0.35); place(y, whoosh(0.26, 500, 1700, 0.6), 0); place(y, burst(0.04, 300, 1800, 0.001, 0.012) * 0.5, 0); place(y, voice(330, 0.12, 0, (700, 1500), 0.6) * 0.18, 0.01); S["jump"] = y
y = blank(0.3); place(y, thud(140, 55, 0.18), 0, 0.9); place(y, filt(noise(0.2), "lp", 1800) * env(0.2, 0.002, 0.05) * 0.5, 0); S["land"] = y
y = blank(0.7); t = tt(0.6); place(y, filt(noise(0.6), "bp", (700, 3800)) * adsr(0.6, 0.02, 0.2, 0.7, 0.2) * (0.8 + 0.2 * np.sin(2 * np.pi * 40 * t)) * 0.7, 0); place(y, crack(0.5, 1000, 5000, 6) * 0.25, 0.05); S["slide"] = y
S["swish"] = whoosh(0.2, 1100, 2800, 0.8)
y = blank(0.35); place(y, whoosh(0.26, 700, 2200, 0.7), 0); place(y, burst(0.03, 300, 2000, 0.0008, 0.01) * 0.5, 0.05); place(y, thud(170, 90, 0.07) * 0.4, 0.05); S["turn"] = y
y = blank(0.6); place(y, thud(130, 50, 0.25), 0, 0.9); place(y, crack(0.3, 400, 3000, 5) * 0.4, 0); place(y, voice(260, 0.22, 3, (650, 1400), -0.9) * 0.35, 0.03); S["stumble"] = y
y = blank(1.6); place(y, whoosh(1.4, 1600, 180, 0.8), 0); t = tt(1.0); f = 700 * (0.4 ** (t / 1.0)); place(y, filt(np.sin(2 * np.pi * np.cumsum(f * (1 + 0.04 * np.sin(2 * np.pi * 6 * t))) / SR) * 0.6 + filt(noise(1.0), "bp", (500, 1400)) * 0.1, "lp", 3000) * adsr(1.0, 0.03, 0.3, 0.8, 0.4) * 0.22, 0.05); S["fall"] = verb(y, 0.9, 0.3)
S["splash"] = verb(splashy(0.8, 200, 3200, 9), 0.4, 0.2)
S["whoosh"] = whoosh(0.6, 280, 2200, 0.9)
y = blank(0.5); [place(y, metal(700 + k * 90, 0.12) * 0.3, k * 0.13) for k in range(3)]; [place(y, burst(0.04, 1500, 6000, 0.0005, 0.01) * 0.4, k * 0.13) for k in range(3)]; S["rail"] = y
y = blank(1.1); t = tt(1.0); place(y, filt(sweep(260, 520, 1.0, "saw"), "lp", 1400) * adsr(1.0, 0.1, 0.3, 0.8, 0.2) * 0.35, 0); place(y, filt(noise(1.0), "bp", (2000, 5200)) * adsr(1.0, 0.1, 0.3, 0.8, 0.2) * (0.7 + 0.3 * np.sin(2 * np.pi * 34 * t)) * 0.4, 0); S["zip"] = y
y = blank(0.6); [place(y, filt(noise(0.12), "bp", (180, 1100)) * env(0.12, 0.02, 0.05) * (0.9 - k * 0.15), k * 0.17) for k in range(3)]; S["flap"] = y
y = blank(0.8); t = tt(0.7); stick = 0.5 + 0.5 * np.sign(np.sin(2 * np.pi * (30 + 14 * t) * t)); place(y, filt(sweep(190, 135, 0.7, "tri") * stick, "bp", (300, 1700)) * adsr(0.7, 0.05, 0.2, 0.8, 0.2) * 0.6, 0); place(y, wood(220, 0.25, 0.4), 0.45); S["creak"] = y
y = blank(1.3); place(y, crack(1.1, 300, 3200, 18), 0, 0.8); place(y, rumble(1.2, 220, 4), 0, 0.7); place(y, thud(100, 40, 0.5), 0.05, 0.7); [place(y, wood(300 + RNG.random() * 300, 0.12, 0.25), 0.2 + RNG.random() * 0.8) for _ in range(6)]; S["crumble"] = verb(y, 0.6, 0.2)
# ---------------------------------------------------------------- traps
y = blank(0.7); place(y, whoosh(0.45, 500, 3200, 0.9), 0); place(y, metal(2100, 0.35) * 0.18, 0.32); S["blade"] = y
y = blank(0.7); t = tt(0.6); z = sweep(240, 240, 0.6, "saw", "lin") * (0.7 + 0.3 * np.sin(2 * np.pi * 47 * t)); place(y, filt(z, "bp", (400, 3000)) * adsr(0.6, 0.03, 0.2, 0.8, 0.15) * 0.4, 0); place(y, filt(noise(0.6), "bp", (2500, 7000)) * adsr(0.6, 0.03, 0.2, 0.8, 0.15) * 0.35, 0); S["saw"] = y
y = blank(1.1); place(y, filt(noise(1.0), "bp", (300, 2600)) * adsr(1.0, 0.04, 0.3, 0.75, 0.3) * 0.8, 0); place(y, filt(noise(1.0), "lp", 260) * adsr(1.0, 0.05, 0.3, 0.7, 0.3) * 0.6, 0); place(y, crack(0.9, 1500, 6000, 10) * 0.25, 0.05); S["fire"] = y
y = blank(1.2); place(y, thud(95, 30, 0.7), 0, 1.1); place(y, filt(noise(0.8), "lp", 900) * env(0.8, 0.002, 0.25) * 0.8, 0); place(y, crack(0.5, 500, 3500, 8) * 0.5, 0.01); [place(y, metal(900 + k * 140, 0.1) * 0.12, 0.03 + k * 0.05) for k in range(5)]; S["gate"] = verb(y, 0.6, 0.22)
y = blank(1.5); place(y, rumble(1.4, 160, 5), 0, 1.0); [place(y, thud(80, 50, 0.2) * 0.4, k * 0.3) for k in range(5)]; place(y, crack(1.2, 300, 1800, 8) * 0.3, 0); S["boulder"] = y
y = blank(0.3); place(y, sweep(3200, 1200, 0.12) * env(0.12, 0.002, 0.08) * 0.3, 0); place(y, burst(0.1, 2000, 7000, 0.001, 0.04) * 0.4, 0); place(y, wood(600, 0.1, 0.4), 0.13); S["dart"] = y
# ---------------------------------------------------------------- wrist guns and hits
y = blank(0.25); place(y, sweep(2200, 520, 0.15, "square") * env(0.15, 0.001, 0.07) * 0.35, 0); place(y, burst(0.05, 1500, 7000, 0.0005, 0.015) * 0.4, 0); S["spark"] = y
y = blank(0.3); [place(y, sweep(2600 - k * 300, 700, 0.12, "square") * env(0.12, 0.001, 0.05) * 0.3, k * 0.05) for k in range(2)]; place(y, burst(0.04, 2000, 8000, 0.0005, 0.012) * 0.4, 0); S["twin"] = y
y = blank(0.6); place(y, wood(180, 0.2, 0.7), 0); place(y, metal(320, 0.3) * 0.15, 0); [place(y, whoosh(0.22, 1600, 3800, 0.35), 0.02 + k * 0.015) for k in range(4)]; S["scatter"] = verb(y, 0.3, 0.12)
y = blank(0.9); place(y, shot(1500, 0.3, 140), 0, 1.2); place(y, sweep(1600, 300, 0.4, "saw") * env(0.4, 0.001, 0.12) * 0.2, 0); S["rifle"] = verb(y, 0.7, 0.28)
y = blank(0.6); z = np.sign(np.sin(2 * np.pi * np.cumsum(220 + 1200 * RNG.random(n_(0.45))) / SR)); place(y, filt(z, "bp", (1200, 6500)) * env(0.45, 0.002, 0.16) * 0.55, 0); place(y, burst(0.3, 2500, 9000, 0.001, 0.1) * 0.4, 0); S["arc"] = verb(y, 0.3, 0.15)
y = blank(0.9); place(y, burst(0.1, 300, 2500, 0.001, 0.04), 0, 0.8); place(y, whoosh(0.7, 2000, 500, 0.8), 0.02); S["rocket"] = y
y = blank(0.5); place(y, filt(noise(0.45), "bp", (250, 2200)) * adsr(0.45, 0.03, 0.15, 0.8, 0.12) * 0.8, 0); place(y, filt(noise(0.45), "lp", 300) * adsr(0.45, 0.03, 0.15, 0.7, 0.12) * 0.5, 0); S["flame"] = y
S["minigun"] = shot(2500, 0.08, 240) * 0.8
y = blank(0.25); place(y, burst(0.08, 600, 4000, 0.0005, 0.02) * 0.8, 0); place(y, thud(220, 100, 0.08) * 0.6, 0); S["hit"] = y
y = blank(1.0); place(y, thud(160, 50, 0.3), 0, 1.0); place(y, crack(0.6, 400, 4000, 14), 0, 0.8); place(y, filt(noise(0.6), "lp", 1500) * env(0.6, 0.002, 0.15) * 0.6, 0); [place(y, wood(400 + RNG.random() * 500, 0.1, 0.2), 0.1 + RNG.random() * 0.4) for _ in range(6)]; S["shatter"] = verb(y, 0.5, 0.18)
y = blank(0.5); place(y, chirp(1900, 800, 0.32, 16, (1300, 2700)) * 0.8, 0); place(y, filt(noise(0.3), "bp", (1200, 3000)) * env(0.3, 0.01, 0.1) * 0.2, 0); S["squawk"] = y
S["boom"] = explosion(1.2, 60, 2600)
y = explosion(2.0, 42, 3000); place(y, filt(noise(1.5), "bp", (300, 2400)) * adsr(1.5, 0.05, 0.4, 0.6, 0.6) * 0.4, 0.1); S["boom_big"] = y
y = blank(1.3); place(y, shatter(1.0, 2600, 26, 1.2), 0, 0.9); place(y, whoosh(0.8, 3000, 900, 0.4), 0); place(y, thud(120, 50, 0.3) * 0.5, 0); S["frost"] = verb(y, 0.7, 0.3)
y = blank(2.4); place(y, burst(0.08, 800, 9000, 0.0003, 0.03) * 1.2, 0); place(y, crack(0.4, 1500, 9000, 12) * 0.7, 0); place(y, thud(70, 25, 1.2) * 0.9, 0.04); place(y, rumble(2.2, 160, 1.5) * env(2.2, 0.05, 0.8), 0.06, 0.9); S["thunder"] = verb(y, 1.2, 0.3)
y = blank(2.0); [place(y, explosion(0.7, 80 + k * 6, 2800) * (0.8 - k * 0.06), k * 0.22) for k in range(5)]; S["cluster"] = y
y = blank(1.4); place(y, burst(0.06, 900, 3500, 0.001, 0.02) * 0.6, 0); place(y, filt(noise(1.3), "lp", 1400) * adsr(1.3, 0.12, 0.4, 0.5, 0.5) * 0.6, 0.03); place(y, filt(noise(1.2), "hp", 4000) * adsr(1.2, 0.05, 0.3, 0.4, 0.5) * 0.15, 0.05); S["smoke"] = y
y = blank(0.4); place(y, whoosh(0.3, 400, 1700, 0.8), 0); place(y, voice(300, 0.1, 0, (700, 1400), 0.4) * 0.12, 0); S["throw"] = y
y = blank(0.9); place(y, wood(240, 0.3), 0); place(y, crack(0.35, 600, 4500, 8), 0.01); place(y, chime([84, 88, 91], 0.05, 0.3, 0.22), 0.18); S["crate"] = verb(y, 0.4, 0.2)
# ---------------------------------------------------------------- powers
y = blank(1.0); place(y, chime([74, 79, 83, 86, 91, 95], 0.04, 0.3, 0.3), 0); place(y, whoosh(0.4, 600, 3600, 0.3), 0); S["power"] = verb(y, 0.5, 0.25)
y = blank(1.0); place(y, sweep(180, 1300, 0.6, "tri") * adsr(0.6, 0.1, 0.2, 0.7, 0.2) * 0.3, 0); [place(y, kalimba(mtof(91 + k * 2), 0.2) * 0.2, 0.4 + k * 0.05) for k in range(4)]; S["magnet"] = verb(y, 0.4, 0.2)
y = blank(1.3); place(y, chime([79, 83, 86, 91], 0.06, 0.6, 0.3, 1.5), 0); place(y, sweep(300, 1400, 0.35, "tri") * env(0.35, 0.01, 0.15) * 0.2, 0); S["shield"] = verb(y, 0.8, 0.35)
y = blank(0.5); place(y, metal(1500, 0.35) * 0.35, 0); place(y, thud(200, 80, 0.15) * 0.5, 0); place(y, sweep(2400, 900, 0.2) * env(0.2, 0.002, 0.1) * 0.15, 0); S["shield_hit"] = verb(y, 0.3, 0.2)
y = blank(1.2); place(y, whoosh(0.9, 300, 3200, 1.0), 0); place(y, horn(62, 0.35, 2400) * 0.3, 0.05); place(y, horn(69, 0.5, 2600) * 0.3, 0.2); S["boost"] = verb(y, 0.5, 0.2)
y = blank(1.2); [place(y, filt(noise(0.14), "bp", (200, 1200)) * env(0.14, 0.02, 0.06) * 0.7, k * 0.14) for k in range(3)]; place(y, chime([76, 81, 85, 88, 93], 0.05, 0.4, 0.25), 0.3); S["wings"] = verb(y, 0.6, 0.3)
y = blank(1.0); place(y, chime([88, 95, 88, 95, 100], 0.07, 0.3, 0.3), 0); S["double"] = verb(y, 0.5, 0.25)
y = blank(1.4); place(y, sweep(700, 110, 1.1, "saw") * env(1.1, 0.02, 0.6) * 0.22, 0); place(y, thud(90, 35, 0.9) * 0.5, 0); place(y, gong(220, 1.2, 0.15), 0); S["slowmo"] = verb(y, 0.9, 0.45)
# ---------------------------------------------------------------- loot
y = blank(0.35); place(y, bell(mtof(93), 0.25, 1.4) * 0.5, 0); place(y, bell(mtof(100), 0.3, 1.4) * 0.42, 0.045); S["coin"] = y
y = blank(0.9); [place(y, bell(mtof(88 + (i % 5) * 2), 0.25, 1.3) * 0.28, i * 0.045) for i in range(12)]; S["coins"] = verb(y, 0.4, 0.2)
y = blank(0.9); place(y, kalimba(mtof(96), 0.5) * 0.5, 0); place(y, kalimba(mtof(103), 0.5) * 0.4, 0.06); place(y, filt(noise(0.5), "hp", 6000) * env(0.5, 0.01, 0.15) * 0.12, 0); S["gem"] = verb(y, 0.5, 0.3)
S["heart"] = verb(arp([72, 76, 79, 84, 88], 0.07, 0.45, "kalimba", 0.5), 0.5, 0.25)
y = blank(0.9); place(y, whoosh(0.3, 900, 3000, 0.5), 0); place(y, chime([84, 88, 91, 96], 0.03, 0.4, 0.3), 0.05); S["ring"] = verb(y, 0.4, 0.25)
# ---------------------------------------------------------------- the Sunfang
y = blank(2.4); place(y, growl_voice(78, 2.0, 950, 0.7), 0, 1.0); place(y, thud(90, 35, 1.4) * 0.6, 0.05); place(y, rumble(2.0, 140, 2) * adsr(2.0, 0.2, 0.5, 0.7, 0.6) * 0.6, 0); place(y, crack(0.8, 300, 1500, 6) * 0.2, 0.2); S["roar"] = verb(y, 1.2, 0.35)
y = blank(0.9); place(y, thud(72, 26, 0.7), 0, 1.2); place(y, filt(noise(0.5), "lp", 500) * env(0.5, 0.003, 0.12) * 0.7, 0); place(y, crack(0.4, 300, 2200, 6) * 0.3, 0.02); S["stomp"] = verb(y, 0.5, 0.2)
S["growl"] = verb(growl_voice(58, 1.2, 700, 0.5), 0.6, 0.25)
y = blank(0.6); place(y, thud(70, 40, 0.16), 0, 1.0); place(y, thud(64, 38, 0.14), 0.19, 0.75); S["heartbeat"] = filt(y, "lp", 400)
# ---------------------------------------------------------------- bosses
y = blank(3.0); place(y, horn(38, 2.2, 900) * 0.6, 0); place(y, horn(45, 2.2, 900) * 0.35, 0.05); place(y, gong(70, 2.6, 0.5), 0); place(y, thud(80, 26, 0.9), 0, 0.9); place(y, thud(80, 26, 0.9), 1.0, 0.75); place(y, growl_voice(66, 1.6, 800, 0.5) * 0.5, 0.6); S["boss"] = verb(y, 1.1, 0.32)
y = blank(0.5); place(y, thud(180, 60, 0.2), 0, 0.8); place(y, crack(0.3, 500, 4000, 6) * 0.6, 0); place(y, metal(480, 0.3) * 0.25, 0); S["boss_hit"] = y
y = blank(3.4); place(y, explosion(1.8, 44, 2800), 0); place(y, crack(1.4, 300, 3000, 20) * 0.6, 0.3); place(y, rumble(2.0, 200, 3) * env(2.0, 0.1, 0.8) * 0.6, 0.2); place(y, chime([72, 76, 79, 84, 88], 0.09, 0.6, 0.3), 1.5); place(y, horn(60, 1.2, 2600) * 0.2, 1.6); S["boss_down"] = verb(y, 1.1, 0.3)
y = blank(1.6); place(y, sweep(200, 1400, 0.6, "saw") * adsr(0.6, 0.4, 0.2, 0.9, 0.05) * 0.22, 0); t = tt(0.9); place(y, filt(sweep(1400, 1300, 0.9, "saw", "lin") * (0.8 + 0.2 * np.sin(2 * np.pi * 60 * t)), "bp", (600, 5000)) * adsr(0.9, 0.01, 0.2, 0.85, 0.2) * 0.4, 0.6); S["beam"] = verb(y, 0.5, 0.25)
y = blank(1.6); place(y, thud(70, 22, 1.0), 0, 1.3); place(y, filt(noise(1.0), "lp", 700) * env(1.0, 0.003, 0.3) * 0.9, 0); place(y, crack(0.8, 300, 2500, 12) * 0.5, 0.02); place(y, rumble(1.4, 150, 4) * env(1.4, 0.05, 0.5) * 0.5, 0.05); S["slam"] = verb(y, 0.8, 0.25)
y = blank(1.6); [place(y, thud(110 - k * 8, 40, 0.3) * 0.7, k * 0.22) for k in range(4)]; place(y, crack(1.2, 300, 2400, 14) * 0.5, 0); place(y, whoosh(0.6, 2000, 400, 0.3), 0); S["rocks"] = y
y = blank(1.3); place(y, burst(0.06, 900, 9000, 0.0003, 0.02) * 1.1, 0); place(y, crack(0.3, 2000, 9000, 10) * 0.8, 0); place(y, thud(90, 30, 0.6) * 0.7, 0.02); place(y, rumble(1.0, 200, 2) * env(1.0, 0.03, 0.4) * 0.5, 0.05); S["bolt"] = verb(y, 0.8, 0.25)
y = blank(1.5); place(y, whoosh(1.2, 200, 1400, 1.0), 0); place(y, filt(noise(1.2), "lp", 400) * adsr(1.2, 0.2, 0.3, 0.6, 0.4) * 0.6, 0); place(y, splashy(0.6, 300, 2500, 5) * 0.4, 0.6); S["wave"] = verb(y, 0.7, 0.25)
y = blank(2.0); place(y, choir([57, 64, 69], 1.6, (500, 900), 0.35), 0); place(y, sweep(300, 1200, 1.2, "tri") * adsr(1.2, 0.3, 0.3, 0.6, 0.4) * 0.15, 0); place(y, chime([93, 88, 81], 0.12, 0.5, 0.15), 0.9); S["summon"] = verb(y, 1.0, 0.4)
y = blank(1.0); place(y, chirp(1300, 500, 0.7, 20, (900, 2200)) * 0.8, 0); place(y, growl_voice(140, 0.6, 1600, 0.4) * 0.4, 0.05); S["screech"] = verb(y, 0.6, 0.25)
# ---------------------------------------------------------------- flow
y = blank(1.6); place(y, bell(mtof(72), 1.2, 0.9) * 0.4, 0); place(y, bell(mtof(79), 1.0, 0.9) * 0.25, 0.08); place(y, thud(110, 45, 0.4) * 0.5, 0); S["leg"] = verb(y, 0.8, 0.3)
S["shrine"] = verb(chime([74, 76, 79, 83, 86, 91], 0.06, 0.6, 0.3, 1.2), 0.9, 0.35)
y = blank(3.2); place(y, chime([67, 72, 76, 79, 84], 0.08, 0.4, 0.3), 0); [place(y, horn(m, 1.4, 3000) * 0.2, 0.45) for m in (67, 72, 76, 79)]; place(y, gong(98, 2.2, 0.3), 0.45); place(y, thud(110, 45, 0.5) * 0.6, 0.45); place(y, choir([72, 76, 79, 84], 1.6, (700, 1200), 0.25), 0.5); [place(y, bell(mtof(96 + k * 2), 0.5, 1.3) * 0.1, 0.6 + k * 0.08) for k in range(6)]; S["stage_clear"] = verb(y, 1.0, 0.32)
y = blank(0.4); place(y, voice(250, 0.22, 0, (650, 1500), -0.8) * 0.5, 0); place(y, thud(200, 80, 0.12) * 0.4, 0); S["ouch"] = y
y = blank(1.2); place(y, thud(90, 40, 0.5), 0, 0.8); place(y, sweep(520, 130, 0.8, "tri") * env(0.8, 0.01, 0.5) * 0.3, 0.05); S["heart_lost"] = verb(y, 0.6, 0.25)
y = blank(2.6); place(y, growl_voice(70, 1.4, 900, 0.6) * 0.9, 0); place(y, thud(80, 25, 0.8), 0.1, 1.0); [place(y, horn(m, 0.6, 1800) * 0.25, 0.6 + i * 0.3) for i, m in enumerate((55, 51, 48, 43))]; S["caught"] = verb(y, 1.0, 0.3)
y = blank(1.6); place(y, sweep(200, 1600, 0.8, "tri") * adsr(0.8, 0.2, 0.2, 0.7, 0.2) * 0.25, 0); place(y, chime([72, 79, 84, 88, 91], 0.07, 0.5, 0.3), 0.5); S["revive"] = verb(y, 0.8, 0.35)
y = blank(0.08); place(y, kalimba(mtof(98), 0.06) * 0.6, 0); S["tick"] = y
y = blank(0.7); place(y, drop(600, 1300, 0.07, 0.5), 0); place(y, bell(mtof(91), 0.3, 1.3) * 0.35, 0.08); place(y, bell(mtof(98), 0.3, 1.3) * 0.3, 0.14); S["bonus"] = verb(y, 0.4, 0.2)
y = blank(1.0); place(y, whoosh(0.7, 2400, 500, 1.0), 0); place(y, thud(100, 40, 0.4) * 0.3, 0.2); S["near"] = verb(y, 0.6, 0.35)
S["combo"] = verb(chime([79, 83, 86, 91, 95, 98], 0.035, 0.25, 0.32), 0.4, 0.22)
y = blank(3.4); place(y, whoosh(1.4, 200, 2400, 0.8), 0); place(y, choir([62, 69, 74, 78], 2.4, (600, 1100), 0.3), 0.6); place(y, gong(82, 2.8, 0.4), 0.9); place(y, chime([86, 90, 93, 98], 0.1, 0.8, 0.18), 1.2); S["world"] = verb(y, 1.2, 0.4)

src = open(os.path.join(HERE, "..", "src", "fang", "sound.ts"), encoding="utf-8").read()
arr = src[src.index("export const FANG_SFX = ["): src.index("] as const;")]
names = re.findall(r'"([a-z0-9_]+)"', arr)
missing = [n for n in names if n not in S]
assert not missing, missing
only = sys.argv[2:] if len(sys.argv) > 2 else None
for n in names:
    if only and n not in only: continue
    write(n, S[n])
print("done:", len(names), "sounds")
