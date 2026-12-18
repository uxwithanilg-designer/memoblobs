"""Thunderback sound effects, synthesised from scratch (numpy + scipy; no samples, all original): the silverback's
heavy footfalls, leaps and ground-shaking landings, punches whooshing into concrete, the two-fisted slam, the chest-
beating roar and the chest drum, grabs, throws, hurts, the knock-down and getting back up, climbing; buildings
cracking, glass bursting, floors crumbling, towers and landmarks collapsing, cars crunched, hit and blown up, debris;
the storm gauntlets (lightning bolts, knuckle rockets, banana lobs, arc chains, laser eyes, the volt gatling, the
thunder nova), dry clicks; bombs (fuel barrel, storm keg, frost keg, banana sticky, vortex melon, coconut cluster);
the robot army's rifles, rockets, tank cannons, artillery whistles, jet fly-bys, drones, mech stomps, robots bursting
into sparks, roof turrets, alarms and wave horns; the titans' horns, mech roars, hits, missiles, laser charges and
beams, stomps, charges, summons, warnings, shield hits and the titan going down; pickups; checkpoints, sector clears,
gates, the crown fanfare, the stage fanfare, the new-city swell, combos, slow-mo and rage. The music is played live in
the game (src/thunder/music.ts).

usage: python scripts/gen_thunder_audio.py [out-dir] [names...]      (default: public/audio/arcade, all sounds)
  Files: sfx_thunder_<name>.mp3 (mono; the game pans and spaces them). Needs ffmpeg on PATH or the imageio-ffmpeg package.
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
    tmp = os.path.join(tempfile.gettempdir(), f"thunder_{name}.wav")
    with wave.open(tmp, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    dst = os.path.join(OUT, f"sfx_thunder_{name}.mp3")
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


def laser(f0, f1, d, g=1.0):
    """a plasma shot: a falling square + saw with a bright click"""
    y = (sweep(f0, f1, d, "square") * 0.5 + sweep(f0 * 1.5, f1 * 1.5, d, "saw") * 0.3) * env(d, 0.001, d * 0.35)
    out = filt(y, "lp", 6000); place(out, burst(0.02, 2000, 9000) * 0.4, 0)
    return out * g


def gunshot(d, low=120, bright=5000, body=1.0):
    y = blank(d)
    place(y, burst(0.03, 1500, 12000, 0.0003, 0.012) * 1.2, 0)
    place(y, filt(noise(d), "lp", bright) * env(d, 0.001, d * 0.25) * 0.8, 0)
    place(y, thud(low * 2, low * 0.6, d * 0.8) * body, 0)
    return y


def chiptone(ms, step, d, kind="square", g=0.3):
    y = blank(step * len(ms) + d)
    for i, m in enumerate(ms): place(y, sweep(mtof(m), mtof(m), d, kind, "lin") * env(d, 0.002, d * 0.5) * g, i * step)
    return y




def drum(f, d, g=1.0):
    """a big skin drum (the chest beat, taiko hits): a pitched thump with a slap of noise"""
    return (thud(f * 1.6, f, d) * 1.0 + filt(noise(d), "bp", (f * 2, f * 9)) * env(d, 0.001, 0.025) * 0.5) * g


def concrete(d, g=1.0):
    """concrete breaking: low crunches, cracks and a gritty tail"""
    y = blank(d)
    place(y, crack(d * 0.7, 300, 3200, 9) * 0.7, 0)
    place(y, filt(noise(d), "lp", 900) * env(d, 0.004, d * 0.3) * 0.7, 0)
    place(y, thud(120, 45, d * 0.5) * 0.8, 0)
    for k in range(6): place(y, burst(0.04, 600, 3500) * 0.3, RNG.random() * d * 0.6)
    return y * g


def robot_burst(d):
    y = blank(d)
    place(y, burst(0.05, 1500, 9000) * 0.6, 0)
    for k in range(9): place(y, burst(0.02, 2000 + k * 500, 9000) * 0.3, 0.02 + k * 0.03)
    place(y, metal(700 + RNG.random() * 400, 0.3) * 0.4, 0.01)
    place(y, sweep(900, 120, 0.3, "square") * env(0.3, 0.003, 0.12) * 0.25, 0)
    place(y, thud(180, 60, 0.25) * 0.6, 0)
    return y


S = {}
# ---------------------------------------------------------------- menus
y = blank(0.14); place(y, drum(320, 0.08, 0.5), 0); place(y, bell(mtof(84), 0.1, 1.0) * 0.3, 0); S["tap"] = y
y = blank(0.6); place(y, whoosh(0.35, 400, 2200, 0.6), 0); place(y, drum(180, 0.2, 0.5), 0.12); place(y, bell(mtof(79), 0.3, 1.0) * 0.25, 0.14); S["open"] = y
y = blank(1.0); [place(y, bell(mtof(m), 0.4, 1.2) * 0.35, 0.06 * i) for i, m in enumerate([79, 83, 86, 91])]; place(y, metal(2400, 0.2) * 0.12, 0.2); S["buy"] = verb(y, 0.5, 0.25)
y = blank(0.6); place(y, metal(600, 0.3) * 0.5, 0); place(y, burst(0.05, 800, 4000) * 0.5, 0); place(y, drum(140, 0.2, 0.5), 0.04); S["equip"] = y
y = blank(1.3); [place(y, brass(m, 0.35, 2600) * 0.3, 0.08 * i) for i, m in enumerate([60, 64, 67, 72])]; place(y, drum(110, 0.4, 0.8), 0.32); S["upgrade"] = verb(y, 0.6, 0.25)
y = blank(2.2); place(y, drum(70, 0.6, 1.0), 0); place(y, drum(70, 0.6, 1.0), 0.28); place(y, growl_voice(80, 1.1, 1300, 0.7) * 0.5, 0.45); [place(y, brass(m, 0.9, 2400) * 0.22, 0.55) for m in (48, 55, 60, 64)]; S["start"] = verb(y, 1.0, 0.3)
# ---------------------------------------------------------------- the silverback
y = blank(0.4); place(y, thud(70, 30, 0.3), 0, 1.0); place(y, filt(noise(0.2), "lp", 500) * env(0.2, 0.003, 0.05) * 0.6, 0); place(y, burst(0.05, 200, 1200) * 0.3, 0.01); S["step"] = y
y = blank(0.6); place(y, whoosh(0.4, 250, 1400, 0.7), 0); place(y, growl_voice(110, 0.3, 1000, 0.5) * 0.35, 0); place(y, thud(90, 50, 0.15) * 0.5, 0); S["jump"] = y
y = blank(0.7); place(y, whoosh(0.5, 300, 2000, 0.8), 0); place(y, drum(200, 0.15, 0.4), 0); S["double"] = y
y = blank(1.2); place(y, thud(60, 22, 0.8), 0, 1.2); place(y, concrete(0.8, 0.6), 0.01); place(y, rumble(0.9, 140, 4) * env(0.9, 0.01, 0.3) * 0.5, 0); S["land"] = verb(y, 0.6, 0.2)
y = blank(0.3); place(y, whoosh(0.22, 600, 2600, 0.9), 0); S["punch"] = y
y = blank(0.8); place(y, thud(130, 40, 0.3) * 1.0, 0); place(y, concrete(0.6, 0.8), 0); place(y, burst(0.03, 1000, 6000) * 0.5, 0); S["punch_hit"] = y
y = blank(2.0); place(y, thud(55, 18, 1.2), 0, 1.4); place(y, concrete(1.2, 0.9), 0.02); place(y, rumble(1.6, 160, 3) * env(1.6, 0.01, 0.6) * 0.7, 0.02); place(y, whoosh(0.9, 2200, 300, 0.5), 0.05); S["slam"] = verb(y, 1.0, 0.25)
y = blank(2.6); place(y, growl_voice(72, 2.2, 1300, 0.9), 0, 1.1); place(y, growl_voice(108, 2.0, 1800, 0.7) * 0.5, 0.05); place(y, rumble(2.2, 200, 5) * env(2.2, 0.1, 0.8) * 0.5, 0); S["roar"] = verb(y, 1.2, 0.3)
y = blank(1.3); [place(y, drum(95 + (k % 2) * 18, 0.25, 1.0 - k * 0.05), k * 0.16) for k in range(7)]; S["beat"] = verb(y, 0.6, 0.2)
y = blank(0.6); place(y, metal(380, 0.4) * 0.6, 0); place(y, crunch(0.3, 0.6), 0); place(y, growl_voice(130, 0.25, 1100, 0.4) * 0.3, 0.05); S["grab"] = y
y = blank(0.9); place(y, growl_voice(100, 0.35, 1200, 0.6) * 0.5, 0); place(y, whoosh(0.7, 200, 1800, 1.0), 0.05); S["throw"] = y
y = blank(0.7); place(y, growl_voice(150, 0.45, 1400, 0.8) * 0.8, 0); place(y, thud(160, 60, 0.2) * 0.6, 0); place(y, burst(0.08, 400, 3000) * 0.4, 0); S["hurt"] = y
y = blank(2.4); place(y, growl_voice(90, 1.2, 1100, 0.9) * 0.8, 0); place(y, sweep(140, 50, 1.2, "saw") * adsr(1.2, 0.05, 0.4, 0.5, 0.5) * 0.2, 0); place(y, thud(60, 20, 1.0), 0.9, 1.3); place(y, concrete(1.0, 0.7), 0.92); S["die"] = verb(y, 1.0, 0.3)
y = blank(1.8); place(y, drum(80, 0.4, 0.9), 0); place(y, drum(80, 0.4, 0.9), 0.2); place(y, growl_voice(85, 1.0, 1300, 0.7) * 0.6, 0.35); [place(y, brass(m, 0.8, 2600) * 0.2, 0.4) for m in (55, 62, 67)]; S["respawn"] = verb(y, 0.9, 0.3)
y = blank(0.5); place(y, concrete(0.35, 0.5), 0); place(y, growl_voice(140, 0.2, 1000, 0.4) * 0.25, 0.05); S["climb"] = y
# ---------------------------------------------------------------- destruction
S["crack"] = concrete(0.7, 1.0)
y = blank(2.2); place(y, concrete(1.4, 1.0), 0); place(y, rumble(1.8, 180, 4) * env(1.8, 0.05, 0.6) * 0.6, 0.05); [place(y, concrete(0.4, 0.35), 0.3 + k * 0.25) for k in range(4)]; S["crumble"] = verb(y, 0.8, 0.22)
y = blank(3.4); place(y, rumble(3.0, 150, 3) * env(3.0, 0.08, 1.1) * 0.9, 0); [place(y, concrete(0.6, 0.6 - k * 0.04), k * 0.22) for k in range(10)]; place(y, shatter(1.2, 2600, 20, 1.0) * 0.4, 0.1); place(y, thud(50, 18, 1.4), 1.4, 1.2); S["collapse"] = verb(y, 1.2, 0.3)
y = blank(5.0); place(y, rumble(4.4, 130, 2.5) * env(4.4, 0.1, 1.6), 0); [place(y, concrete(0.8, 0.7 - k * 0.03), k * 0.25) for k in range(14)]; place(y, shatter(1.6, 2400, 30, 1.0) * 0.45, 0.2); place(y, thud(45, 15, 1.8), 2.2, 1.4); [place(y, metal(f, 1.4) * 0.15, 0.5) for f in (220, 330)]; S["collapse_big"] = verb(y, 1.6, 0.35)
S["glass"] = verb(shatter(0.9, 3000, 26, 1.2), 0.5, 0.2)
y = blank(0.8); place(y, crunch(0.6, 1.0), 0); place(y, metal(420, 0.5) * 0.4, 0.02); place(y, shatter(0.4, 3400, 10, 0.8) * 0.3, 0.03); S["car_crush"] = y
y = blank(0.6); place(y, metal(520, 0.4) * 0.6, 0); place(y, thud(160, 70, 0.2) * 0.6, 0); place(y, burst(0.05, 1200, 6000) * 0.4, 0); S["car_hit"] = y
y = blank(2.0); place(y, explosion(1.4, 60, 2800), 0); place(y, metal(300, 1.0) * 0.25, 0.05); place(y, shatter(0.5, 3200, 12, 0.8) * 0.3, 0.02); S["car_boom"] = verb(y, 0.8, 0.25)
y = blank(0.8); [place(y, burst(0.04, 500, 3000) * 0.5, k * 0.06 + RNG.random() * 0.03) for k in range(10)]; S["debris"] = y
# ---------------------------------------------------------------- storm gauntlets
y = blank(0.45); t = tt(0.3); place(y, filt(noise(0.3) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 55 * t))), "bp", (900, 9000)) * env(0.3, 0.001, 0.1), 0); place(y, zap(2600, 500, 0.18, "saw") * 0.35, 0); place(y, thud(140, 70, 0.12) * 0.4, 0); S["bolt"] = y
y = blank(1.0); place(y, burst(0.05, 400, 3000) * 0.6, 0); place(y, whoosh(0.8, 500, 2600, 0.8), 0.02); place(y, filt(noise(0.8), "lp", 1500) * adsr(0.8, 0.03, 0.2, 0.5, 0.2) * 0.4, 0.02); S["rocket"] = y
y = blank(0.6); place(y, thud(220, 110, 0.15) * 0.6, 0); place(y, whoosh(0.45, 400, 1200, 0.5), 0.05); place(y, drop(300, 700, 0.1, 0.4), 0); S["lob"] = y
y = blank(0.7); t = tt(0.5); place(y, filt(noise(0.5) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 80 * t))), "bp", (700, 9000)) * env(0.5, 0.002, 0.2), 0); [place(y, zap(3000 - k * 400, 800, 0.08, "saw") * 0.25, k * 0.07) for k in range(4)]; S["chain"] = y
y = blank(0.25); t = tt(0.22); place(y, filt(sweep(1400, 1350, 0.22, "saw", "lin") * (0.7 + 0.3 * np.sin(2 * np.pi * 70 * t)), "bp", (700, 6000)) * env(0.22, 0.004, 0.12) * 0.6, 0); S["beam"] = y
y = blank(0.09); place(y, gunshot(0.08, 200, 6000, 0.5), 0); place(y, zap(3000, 1500, 0.04, "square") * 0.2, 0); S["gatling"] = y
y = blank(1.6); place(y, sweep(200, 1600, 0.3, "saw") * env(0.3, 0.2, 0.1) * 0.3, 0); place(y, explosion(1.0, 50, 3600) * 0.7, 0.25); t = tt(0.9); place(y, filt(noise(0.9) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 40 * t))), "bp", (600, 8000)) * env(0.9, 0.002, 0.3) * 0.5, 0.25); S["nova"] = verb(y, 0.9, 0.3)
y = blank(0.5); t = tt(0.35); place(y, filt(noise(0.35) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 65 * t))), "bp", (1200, 9000)) * env(0.35, 0.002, 0.12), 0); S["zap"] = y
y = blank(0.15); place(y, metal(2200, 0.07) * 0.4, 0); place(y, burst(0.02, 3000, 8000) * 0.3, 0); S["dry"] = y
# ---------------------------------------------------------------- bombs
y = blank(1.9); place(y, explosion(1.3, 60, 2800), 0); place(y, filt(noise(1.2), "lp", 1800) * adsr(1.2, 0.05, 0.4, 0.4, 0.5) * 0.4, 0.05); S["boom"] = verb(y, 0.8, 0.25)
y = blank(3.0); place(y, explosion(2.2, 40, 3200), 0); place(y, rumble(2.4, 160, 3) * env(2.4, 0.05, 1.0) * 0.6, 0.1); place(y, concrete(1.0, 0.4), 0.1); S["boom_big"] = verb(y, 1.2, 0.3)
y = blank(1.5); place(y, shatter(1.0, 3200, 24, 1.2), 0); place(y, thud(160, 60, 0.3) * 0.6, 0); place(y, filt(noise(1.0), "hp", 3500) * env(1.0, 0.01, 0.35) * 0.3, 0); S["frost"] = verb(y, 0.8, 0.3)
y = blank(1.6); t = tt(1.0); place(y, filt(noise(1.0) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 42 * t))), "bp", (700, 9000)) * env(1.0, 0.002, 0.35), 0); place(y, explosion(1.0, 55, 2600) * 0.7, 0); S["storm_keg"] = verb(y, 0.8, 0.3)
y = blank(0.5); place(y, drop(420, 180, 0.14, 0.8), 0); place(y, burst(0.06, 500, 2400) * 0.5, 0); S["sticky"] = y
y = blank(2.4); place(y, sweep(70, 30, 1.6, "sine") * adsr(1.6, 0.3, 0.4, 0.8, 0.4) * 0.9, 0); place(y, whoosh(1.4, 2600, 160, 1.0), 0); place(y, explosion(1.0, 40, 2200) * 0.9, 1.3); S["vortex"] = verb(y, 1.0, 0.35)
y = blank(2.0); [place(y, explosion(0.7, 70 + k * 10, 2600) * 0.55, k * 0.13) for k in range(6)]; S["cluster"] = verb(y, 0.8, 0.25)
# ---------------------------------------------------------------- the robot army
y = blank(0.2); place(y, gunshot(0.15, 220, 6500, 0.5), 0); place(y, laser(1400, 600, 0.08, 0.3), 0); S["e_gun"] = y
y = blank(1.0); place(y, burst(0.04, 600, 4000) * 0.6, 0); place(y, whoosh(0.8, 900, 2400, 0.7), 0.02); S["e_rocket"] = y
y = blank(1.4); place(y, gunshot(0.6, 55, 3800, 1.5), 0); place(y, rumble(0.9, 200, 4) * env(0.9, 0.01, 0.3) * 0.4, 0.02); S["e_cannon"] = verb(y, 0.8, 0.25)
y = blank(1.6); place(y, sweep(2400, 700, 1.1, "sine") * adsr(1.1, 0.1, 0.3, 0.7, 0.1) * 0.3, 0); place(y, explosion(0.6, 70, 2400) * 0.4, 1.1); S["e_shell"] = y
y = blank(2.4); place(y, whoosh(2.2, 300, 3600, 1.0), 0); place(y, filt(noise(2.2), "lp", 1200) * np.sin(np.pi * np.clip(tt(2.2) / 2.2, 0, 1)) ** 2 * 0.6, 0); place(y, sweep(1800, 900, 2.0, "saw") * np.sin(np.pi * np.clip(tt(2.0) / 2.0, 0, 1)) ** 3 * 0.05, 0.1); S["e_jet"] = y
y = blank(0.8); t = tt(0.7); place(y, filt(sweep(260, 300, 0.7, "saw", "lin") * (0.6 + 0.4 * np.sin(2 * np.pi * 34 * t)), "bp", (300, 3000)) * adsr(0.7, 0.05, 0.2, 0.7, 0.2) * 0.6, 0); S["e_drone"] = y
y = blank(1.2); place(y, thud(60, 24, 0.7), 0, 1.2); place(y, metal(240, 0.6) * 0.35, 0.02); place(y, sweep(300, 180, 0.3, "saw") * env(0.3, 0.05, 0.1) * 0.15, 0.1); S["e_mech"] = verb(y, 0.6, 0.2)
S["robot_die"] = robot_burst(0.9)
y = blank(0.2); place(y, gunshot(0.16, 260, 7000, 0.4), 0); place(y, metal(1600, 0.08) * 0.2, 0); S["turret"] = y
y = blank(1.6); [place(y, siren_wail(0.38, 700, 1100, 2.6) * 0.35, k * 0.4) for k in range(4)]; S["alarm"] = y
y = blank(2.2); place(y, horn(45, 1.6, 1200) * 0.6, 0); place(y, horn(52, 1.6, 1200) * 0.4, 0.03); place(y, drum(70, 0.5, 0.7), 0); place(y, drum(70, 0.5, 0.7), 0.3); S["horn"] = verb(y, 1.0, 0.3)
# ---------------------------------------------------------------- titans
y = blank(3.4); place(y, horn(33, 2.6, 800) * 0.6, 0); place(y, horn(40, 2.6, 800) * 0.45, 0.06); place(y, metal(110, 2.4) * 0.2, 0.1); [place(y, drum(55, 0.9, 1.0), k * 0.75) for k in range(4)]; S["boss"] = verb(y, 1.4, 0.35)
y = blank(2.6); place(y, growl_voice(48, 2.2, 1300, 1.0), 0, 0.9); place(y, sweep(180, 60, 2.0, "saw") * adsr(2.0, 0.2, 0.6, 0.6, 0.6) * 0.3, 0); [place(y, metal(f, 1.6) * 0.12, 0.1) for f in (180, 270)]; S["boss_roar"] = verb(y, 1.3, 0.35)
y = blank(0.6); place(y, metal(420, 0.4) * 0.55, 0); place(y, thud(170, 60, 0.2) * 0.7, 0); place(y, burst(0.05, 1000, 7000) * 0.4, 0); S["boss_hit"] = y
y = blank(5.0); place(y, explosion(2.4, 36, 3400), 0); [place(y, explosion(0.8, 60, 2600) * 0.5, 0.5 + k * 0.4) for k in range(5)]; place(y, rumble(3.4, 160, 2.5) * env(3.4, 0.1, 1.2) * 0.7, 0.2); place(y, thud(45, 15, 1.6), 2.6, 1.3); [place(y, brass(m, 1.8, 2800) * 0.16, 2.8) for m in (55, 62, 67, 71)]; S["boss_down"] = verb(y, 1.5, 0.35)
y = blank(1.1); place(y, burst(0.05, 500, 3500) * 0.6, 0); place(y, whoosh(0.9, 600, 2800, 0.8), 0.02); place(y, sweep(1600, 1300, 0.9, "sine") * adsr(0.9, 0.05, 0.3, 0.5, 0.2) * 0.12, 0.02); S["missile"] = y
y = blank(1.6); place(y, sweep(120, 1600, 1.4, "saw") * adsr(1.4, 1.2, 0.1, 0.9, 0.1) * 0.3, 0); place(y, filt(noise(1.4), "hp", 3000) * adsr(1.4, 1.2, 0.1, 0.8, 0.1) * 0.2, 0); S["laser_charge"] = verb(y, 0.6, 0.25)
y = blank(1.8); place(y, gunshot(0.4, 80, 8000, 0.8), 0); t = tt(1.4); place(y, filt(sweep(900, 850, 1.4, "saw", "lin") * (0.8 + 0.2 * np.sin(2 * np.pi * 55 * t)), "bp", (400, 6000)) * adsr(1.4, 0.01, 0.3, 0.8, 0.3) * 0.5, 0.02); S["laser"] = verb(y, 0.8, 0.25)
y = blank(1.8); place(y, thud(50, 16, 1.0), 0, 1.4); place(y, concrete(1.0, 0.8), 0); place(y, metal(160, 1.2) * 0.25, 0.02); S["stomp"] = verb(y, 0.9, 0.25)
y = blank(1.5); place(y, engine(60, 140, 1.3, 6, 0.5) * 0.5, 0); place(y, whoosh(1.2, 200, 1800, 0.9), 0.05); place(y, metal(220, 0.8) * 0.2, 0); S["charge"] = verb(y, 0.7, 0.25)
y = blank(2.0); place(y, sweep(80, 700, 1.2, "saw") * adsr(1.2, 0.4, 0.3, 0.7, 0.3) * 0.25, 0); place(y, siren_wail(1.0, 500, 900, 3) * 0.2, 0.2); place(y, thud(100, 40, 0.4) * 0.6, 1.2); S["summon"] = verb(y, 1.0, 0.35)
y = blank(0.8); [place(y, sweep(1300, 1300, 0.12, "square", "lin") * env(0.12, 0.004, 0.1) * 0.25, k * 0.2) for k in range(3)]; S["warn"] = y
y = blank(0.5); place(y, sweep(900, 1600, 0.2, "sine") * env(0.2, 0.002, 0.1) * 0.4, 0); place(y, filt(noise(0.3), "hp", 3000) * env(0.3, 0.002, 0.1) * 0.4, 0); S["shield_hit"] = y
# ---------------------------------------------------------------- pickups
y = blank(0.3); place(y, bell(mtof(91), 0.2, 1.3) * 0.5, 0); place(y, bell(mtof(98), 0.2, 1.3) * 0.35, 0.05); S["coin"] = y
y = blank(0.8); [place(y, bell(mtof(m), 0.25, 1.3) * 0.35, k * 0.04) for k, m in enumerate([86, 91, 95, 98, 103])]; S["coins"] = verb(y, 0.4, 0.2)
y = blank(1.0); place(y, bell(mtof(96), 0.7, 1.4) * 0.45, 0); place(y, bell(mtof(103), 0.6, 1.4) * 0.3, 0.08); place(y, chime([91, 98, 103], 0.05, 0.4, 0.2), 0); S["gem"] = verb(y, 0.6, 0.3)
y = blank(1.0); [place(y, brass(m, 0.3, 2400) * 0.3, k * 0.07) for k, m in enumerate([67, 72, 76, 79])]; place(y, bell(mtof(91), 0.5, 1.1) * 0.25, 0.28); S["heart"] = verb(y, 0.6, 0.3)
y = blank(0.7); place(y, wood(600, 0.15, 0.6), 0); place(y, drop(400, 900, 0.12, 0.5), 0.05); place(y, chime([79, 84, 88], 0.05, 0.3, 0.2), 0.12); S["banana"] = verb(y, 0.5, 0.25)
y = blank(1.3); place(y, sweep(200, 1800, 0.5, "saw") * adsr(0.5, 0.2, 0.2, 0.8, 0.1) * 0.2, 0); place(y, drum(110, 0.3, 0.6), 0.45); place(y, chime([79, 84, 88, 91, 96], 0.04, 0.4, 0.22), 0.45); S["power"] = verb(y, 0.7, 0.35)
y = blank(0.6); place(y, zap(800, 2400, 0.15, "saw") * 0.3, 0); place(y, chime([84, 91], 0.05, 0.3, 0.2), 0.05); S["cell"] = y
y = blank(0.8); place(y, wood(300, 0.25, 0.8), 0); place(y, crack(0.4, 400, 3000, 6) * 0.4, 0.02); place(y, metal(900, 0.3) * 0.2, 0.05); S["crate"] = y
# ---------------------------------------------------------------- flow
y = blank(1.6); place(y, drum(100, 0.4, 0.7), 0); [place(y, brass(m, 0.7, 2600) * 0.22, 0.12) for m in (60, 67, 72)]; place(y, bell(mtof(84), 0.9, 1.1) * 0.25, 0.14); S["check"] = verb(y, 0.8, 0.3)
y = blank(2.6); [place(y, drum(90, 0.35, 0.8), k * 0.18) for k in range(3)]; [place(y, brass(m, 0.5, 2800) * 0.24, 0.54 + k * 0.18) for k, m in enumerate([60, 64, 67, 72])]; place(y, gong(98, 1.6, 0.25), 1.1); S["sector"] = verb(y, 1.0, 0.3)
y = blank(1.8); place(y, sweep(100, 600, 1.0, "saw") * adsr(1.0, 0.3, 0.3, 0.6, 0.3) * 0.2, 0); place(y, shatter(0.8, 2800, 20, 1.0) * 0.6, 0.9); place(y, thud(80, 35, 0.5) * 0.6, 0.9); S["gate"] = verb(y, 0.8, 0.3)
y = blank(3.6); place(y, gong(70, 3.0, 0.6), 0); [place(y, brass(m, 1.6, 3000) * 0.22, 0.3) for m in (55, 62, 67, 71, 74)]; [place(y, bell(mtof(m), 0.8, 1.3) * 0.2, 0.3 + k * 0.08) for k, m in enumerate([86, 91, 95, 98])]; S["crown"] = verb(y, 1.4, 0.35)
y = blank(4.0); [place(y, drum(80, 0.4, 0.9), k * 0.22) for k in range(4)]; [place(y, brass(m, 0.4, 3000) * 0.24, 0.9 + k * 0.16) for k, m in enumerate([60, 64, 67, 72])]; [place(y, brass(m, 1.8, 3200) * 0.2, 1.6) for m in (60, 67, 72, 76, 79)]; place(y, gong(90, 2.2, 0.3), 1.6); S["stage_clear"] = verb(y, 1.4, 0.35)
y = blank(3.6); place(y, whoosh(1.4, 200, 2400, 0.8), 0); place(y, choir([57, 64, 69, 73], 2.6, (600, 1100), 0.32), 0.6); [place(y, drum(70, 0.6, 0.8), 0.6 + k * 0.5) for k in range(4)]; place(y, gong(78, 2.6, 0.35), 0.9); S["world"] = verb(y, 1.3, 0.35)
y = blank(0.6); [place(y, bell(mtof(m), 0.25, 1.2) * 0.3, k * 0.035) for k, m in enumerate([79, 83, 86, 91, 95])]; place(y, drum(160, 0.15, 0.4), 0); S["combo"] = verb(y, 0.4, 0.22)
y = blank(1.6); place(y, sweep(700, 110, 1.2, "sine") * adsr(1.2, 0.05, 0.4, 0.6, 0.4) * 0.4, 0); place(y, filt(noise(1.2), "lp", 600) * adsr(1.2, 0.2, 0.3, 0.5, 0.4) * 0.3, 0); S["slowmo"] = verb(y, 1.0, 0.4)
y = blank(2.0); place(y, growl_voice(66, 1.4, 1200, 1.0) * 0.8, 0); [place(y, drum(75, 0.3, 0.8), k * 0.12) for k in range(6)]; place(y, sweep(60, 240, 1.2, "saw") * adsr(1.2, 0.6, 0.2, 0.7, 0.3) * 0.25, 0); S["rage"] = verb(y, 1.0, 0.3)

src = open(os.path.join(HERE, "..", "src", "thunder", "sound.ts"), encoding="utf-8").read()
arr = src[src.index("export const THUNDER_SFX = ["): src.index("] as const;")]
names = re.findall(r'"([a-z0-9_]+)"', arr)
missing = [n for n in names if n not in S]
assert not missing, missing
only = sys.argv[2:] if len(sys.argv) > 2 else None
for n in names:
    if only and n not in only: continue
    write(n, S[n])
print("done:", len(names), "sounds")
