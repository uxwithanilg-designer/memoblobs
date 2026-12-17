"""Vaultstrike sound effects, synthesised from scratch (numpy + scipy; no samples, all original): the guns from the
Blip Pistol to the Prism Beam (zappy pistol, plasma SMG, voxel shotgun, battle rifle, spinning minigun, sniper crack,
rail slug, flamer, lightning arc, rocket cubes, laser beam, gloop cannon), reloads, dry clicks, swaps, hit markers,
headshot dings, kill confirms and shield clanks; cube bombs (frag, sticky, frost, shock, cluster, void); footsteps on
blocks, jumps, the jet-boot double jump, landings, slides, jump pads, boost rings, crumbling blocks, laser zaps, falls,
hurts, heals, the glitch-out and respawn; the Glitch Legion's blasters, sniper charge-ups and lasers, lobs, slashes,
spider hisses, smasher stomps, patchbot heals, portal spawns and voxel pops; vault bosses' horns, roars, hits, slams,
sweeps, missiles, ring blasts, charges, novas, meteors, summons and enrage; pickups; checkpoints, sector clears, wave
horns, gates, the stage fanfare, core alarms, warnings, slow-mo, combos and the new-world swell. The music is played
live in the game (src/vault/music.ts).

usage: python scripts/gen_vault_audio.py [out-dir] [names...]      (default: public/audio/arcade, all sounds)
  Files: sfx_vault_<name>.mp3 (mono; the game pans and spaces them). Needs ffmpeg on PATH or the imageio-ffmpeg package.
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
    tmp = os.path.join(tempfile.gettempdir(), f"vault_{name}.wav")
    with wave.open(tmp, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    dst = os.path.join(OUT, f"sfx_vault_{name}.mp3")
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


S = {}
# ---------------------------------------------------------------- menus
y = blank(0.12); place(y, chiptone([88], 0.0, 0.06, "square", 0.25), 0); place(y, burst(0.02, 3000, 9000) * 0.2, 0); S["tap"] = y
y = blank(0.5); place(y, whoosh(0.3, 500, 2600, 0.6), 0); place(y, chiptone([76, 83], 0.06, 0.12, "tri", 0.3), 0.08); S["open"] = y
S["buy"] = verb(chiptone([84, 88, 91, 96], 0.05, 0.14, "square", 0.22), 0.4, 0.2)
y = blank(0.5); place(y, metal(900, 0.25) * 0.3, 0); place(y, burst(0.04, 800, 4000) * 0.5, 0); place(y, metal(1400, 0.2) * 0.2, 0.09); S["equip"] = y
S["upgrade"] = verb(chiptone([72, 76, 79, 84, 88, 91], 0.05, 0.16, "square", 0.22), 0.5, 0.25)
y = blank(1.6); place(y, sweep(110, 880, 0.7, "saw") * adsr(0.7, 0.3, 0.2, 0.8, 0.1) * 0.25, 0); place(y, thud(90, 40, 0.5), 0.6, 0.9); place(y, chiptone([72, 79, 84, 91], 0.06, 0.3, "square", 0.2), 0.65); S["start"] = verb(y, 0.8, 0.3)
# ---------------------------------------------------------------- guns
S["blip"] = laser(1800, 420, 0.16)
S["pulse"] = laser(1300, 600, 0.09, 0.8)
y = blank(0.6); place(y, gunshot(0.5, 90, 4200, 1.3), 0); [place(y, burst(0.05, 1500, 7000) * 0.3, 0.01 + k * 0.006) for k in range(5)]; place(y, metal(600, 0.2) * 0.15, 0.25); S["scatter"] = verb(y, 0.4, 0.15)
y = blank(0.25); place(y, gunshot(0.2, 140, 6000, 0.8), 0); place(y, laser(900, 300, 0.1, 0.4), 0); S["bolt"] = y
y = blank(0.08); place(y, gunshot(0.07, 160, 5000, 0.6), 0); S["brick"] = y
y = blank(1.4); place(y, gunshot(0.5, 70, 7000, 1.4), 0); place(y, crack(0.9, 800, 6000, 6) * 0.25, 0.05); place(y, sweep(2200, 600, 0.4, "saw") * env(0.4, 0.001, 0.15) * 0.2, 0); S["nova"] = verb(y, 1.0, 0.3)
y = blank(1.0); place(y, sweep(300, 2400, 0.12, "saw") * env(0.12, 0.05, 0.1) * 0.3, 0); place(y, gunshot(0.4, 80, 9000, 1.0), 0.1); place(y, filt(sweep(3000, 3000, 0.6, "saw", "lin"), "bp", (2000, 6000)) * env(0.6, 0.001, 0.2) * 0.25, 0.1); S["rail"] = verb(y, 0.8, 0.3)
y = blank(0.25); place(y, filt(noise(0.25), "bp", (300, 2200)) * adsr(0.25, 0.02, 0.1, 0.6, 0.08) * 0.8, 0); place(y, filt(noise(0.25), "lp", 300) * env(0.25, 0.01, 0.1) * 0.5, 0); S["ember"] = y
y = blank(0.3); t = tt(0.25); place(y, filt(noise(0.25) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 60 * t))), "bp", (1500, 9000)) * env(0.25, 0.001, 0.08), 0); place(y, zap(2400, 800, 0.12, "saw") * 0.3, 0); S["volt"] = y
y = blank(0.9); place(y, whoosh(0.6, 300, 1600, 0.6), 0.02); place(y, thud(160, 70, 0.25) * 0.7, 0); place(y, burst(0.05, 600, 3000) * 0.6, 0); S["cube"] = verb(y, 0.4, 0.15)
y = blank(0.18); t = tt(0.16); place(y, filt(sweep(1600, 1500, 0.16, "saw", "lin") * (0.7 + 0.3 * np.sin(2 * np.pi * 90 * t)), "bp", (800, 6000)) * env(0.16, 0.005, 0.1) * 0.6, 0); S["prism"] = y
y = blank(0.4); place(y, sweep(500, 140, 0.25, "sine") * env(0.25, 0.002, 0.12) * 0.7, 0); place(y, filt(noise(0.2), "lp", 900) * env(0.2, 0.01, 0.06) * 0.5, 0); place(y, drop(300, 900, 0.08, 0.4), 0.05); S["gloop"] = y
y = blank(0.8); place(y, metal(1500, 0.12) * 0.4, 0); place(y, burst(0.04, 800, 4000) * 0.5, 0.02); place(y, metal(900, 0.15) * 0.35, 0.35); place(y, burst(0.05, 1000, 5000) * 0.6, 0.4); place(y, metal(2000, 0.08) * 0.3, 0.55); S["reload"] = y
y = blank(0.12); place(y, metal(2200, 0.06) * 0.4, 0); place(y, burst(0.02, 3000, 8000) * 0.3, 0); S["empty"] = y
y = blank(0.4); place(y, whoosh(0.2, 600, 2400, 0.4), 0); place(y, metal(1200, 0.15) * 0.3, 0.12); S["swap"] = y
y = blank(0.08); place(y, sweep(2600, 2600, 0.05, "square", "lin") * env(0.05, 0.001, 0.02) * 0.3, 0); place(y, burst(0.02, 3000, 9000) * 0.25, 0); S["hit"] = y
y = blank(0.4); place(y, bell(mtof(100), 0.35, 1.4) * 0.5, 0); place(y, burst(0.02, 3000, 9000) * 0.3, 0); S["head"] = verb(y, 0.3, 0.2)
y = blank(0.4); place(y, chiptone([91, 96], 0.05, 0.12, "square", 0.25), 0); place(y, thud(200, 80, 0.12) * 0.3, 0); S["kill"] = y
y = blank(0.3); place(y, metal(700, 0.25) * 0.6, 0); place(y, burst(0.03, 1200, 5000) * 0.5, 0); S["clank"] = y
y = blank(0.5); place(y, bell(mtof(96), 0.4, 1.6) * 0.4, 0); place(y, bell(mtof(103), 0.3, 1.6) * 0.3, 0.04); place(y, gunshot(0.15, 160, 7000, 0.5), 0); S["crit"] = verb(y, 0.4, 0.2)
# ---------------------------------------------------------------- bombs
y = blank(0.5); place(y, whoosh(0.35, 700, 2200, 0.7), 0); place(y, wood(500, 0.08, 0.4), 0); S["throw"] = y
y = blank(1.8); place(y, explosion(1.2, 60, 2600), 0); place(y, crack(0.6, 600, 4000, 10) * 0.3, 0.05); S["boom"] = verb(y, 0.8, 0.25)
y = blank(2.8); place(y, explosion(2.0, 42, 3000), 0); place(y, rumble(2.2, 160, 3) * env(2.2, 0.05, 0.9) * 0.6, 0.1); place(y, crack(1.2, 400, 4000, 18) * 0.35, 0.1); S["boom_big"] = verb(y, 1.1, 0.3)
y = blank(1.4); place(y, shatter(1.0, 3200, 22, 1.2), 0); place(y, filt(noise(1.0), "hp", 3000) * env(1.0, 0.01, 0.3) * 0.3, 0); place(y, thud(160, 60, 0.3) * 0.5, 0); S["frost"] = verb(y, 0.7, 0.3)
y = blank(1.2); t = tt(0.8); place(y, filt(noise(0.8) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 45 * t))), "bp", (800, 9000)) * env(0.8, 0.002, 0.3) * 0.9, 0); place(y, thud(120, 40, 0.5) * 0.7, 0); S["shock"] = verb(y, 0.6, 0.25)
y = blank(2.2); place(y, sweep(60, 30, 1.6, "sine") * adsr(1.6, 0.3, 0.4, 0.8, 0.4) * 0.9, 0); place(y, whoosh(1.4, 2400, 150, 1.0), 0); place(y, explosion(0.9, 40, 1800) * 0.8, 1.2); S["void"] = verb(y, 1.0, 0.35)
y = blank(0.4); place(y, drop(400, 200, 0.12, 0.7), 0); place(y, burst(0.05, 600, 2400) * 0.4, 0); place(y, chiptone([84], 0, 0.08, "square", 0.15), 0.15); S["sticky"] = y
# ---------------------------------------------------------------- moves
y = blank(0.12); place(y, burst(0.05, 300, 2200, 0.001, 0.02) * 0.8, 0); place(y, thud(160, 90, 0.05) * 0.4, 0); S["step"] = y
y = blank(0.3); place(y, whoosh(0.2, 600, 2000, 0.5), 0); place(y, thud(140, 90, 0.08) * 0.3, 0); S["jump"] = y
y = blank(0.5); place(y, filt(noise(0.35), "bp", (500, 3500)) * adsr(0.35, 0.01, 0.1, 0.5, 0.15) * 0.7, 0); place(y, sweep(300, 900, 0.2, "saw") * env(0.2, 0.005, 0.1) * 0.15, 0); S["double"] = y
y = blank(0.3); place(y, thud(120, 50, 0.15) * 0.9, 0); place(y, burst(0.08, 200, 1500) * 0.6, 0); S["land"] = y
y = blank(0.6); place(y, filt(noise(0.5), "bp", (400, 3000)) * adsr(0.5, 0.02, 0.2, 0.6, 0.15) * 0.6, 0); S["slide"] = y
y = blank(0.8); place(y, sweep(120, 900, 0.35, "square") * env(0.35, 0.002, 0.25) * 0.3, 0); place(y, thud(90, 200, 0.2) * 0.6, 0); place(y, whoosh(0.5, 400, 2400, 0.7), 0.05); S["pad"] = verb(y, 0.5, 0.2)
y = blank(0.9); place(y, sweep(500, 2000, 0.3, "tri") * env(0.3, 0.01, 0.2) * 0.3, 0); place(y, whoosh(0.6, 800, 3000, 0.7), 0); place(y, chiptone([84, 91], 0.05, 0.12, "square", 0.15), 0.05); S["ring"] = verb(y, 0.5, 0.25)
y = blank(0.9); place(y, crack(0.7, 300, 2400, 12) * 0.7, 0); place(y, thud(100, 40, 0.3) * 0.5, 0.05); S["crumble"] = y
y = blank(0.5); t = tt(0.35); place(y, filt(noise(0.35) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 70 * t))), "bp", (900, 8000)) * env(0.35, 0.002, 0.15), 0); place(y, zap(1800, 300, 0.25) * 0.35, 0); S["zap"] = y
y = blank(1.4); place(y, whoosh(1.2, 2400, 300, 0.9), 0); place(y, sweep(800, 120, 1.1, "tri") * env(1.1, 0.05, 0.6) * 0.2, 0); S["fall"] = y
y = blank(0.35); place(y, thud(200, 90, 0.12) * 0.7, 0); place(y, burst(0.08, 400, 3000) * 0.5, 0); place(y, voice(260, 0.18, 0, (650, 1500), -0.8) * 0.35, 0.01); S["hurt"] = y
S["heal"] = verb(chiptone([72, 76, 79, 84, 88], 0.04, 0.2, "tri", 0.3), 0.5, 0.3)
y = blank(1.6); place(y, sweep(800, 80, 1.0, "square") * env(1.0, 0.01, 0.5) * 0.3, 0); [place(y, burst(0.05, 1000, 8000) * 0.4, 0.05 + k * 0.07) for k in range(8)]; place(y, thud(100, 30, 0.6) * 0.6, 0.1); S["die"] = verb(y, 0.7, 0.3)
y = blank(1.2); place(y, sweep(120, 1400, 0.6, "saw") * adsr(0.6, 0.2, 0.2, 0.8, 0.15) * 0.2, 0); place(y, chiptone([72, 79, 84, 88, 91], 0.05, 0.2, "square", 0.2), 0.45); S["respawn"] = verb(y, 0.7, 0.35)
y = blank(0.8); place(y, sweep(300, 1200, 0.4, "tri") * adsr(0.4, 0.05, 0.1, 0.7, 0.2) * 0.3, 0); place(y, filt(noise(0.6), "hp", 4000) * env(0.6, 0.02, 0.2) * 0.2, 0); S["shield"] = verb(y, 0.5, 0.3)
y = blank(0.4); place(y, whoosh(0.3, 400, 3000, 0.9), 0); place(y, thud(100, 200, 0.1) * 0.3, 0); S["dash"] = y
# ---------------------------------------------------------------- the Glitch Legion
S["e_bolt"] = laser(900, 260, 0.18, 0.9)
y = blank(1.0); place(y, sweep(300, 2400, 0.9, "sine") * adsr(0.9, 0.7, 0.1, 0.9, 0.05) * 0.35, 0); place(y, filt(noise(0.9), "hp", 5000) * adsr(0.9, 0.6, 0.1, 0.8, 0.05) * 0.15, 0); S["e_charge"] = y
y = blank(0.8); place(y, gunshot(0.4, 90, 8000, 0.8), 0); place(y, filt(sweep(2600, 2400, 0.5, "saw", "lin"), "bp", (1500, 7000)) * env(0.5, 0.001, 0.2) * 0.4, 0); S["e_laser"] = verb(y, 0.6, 0.25)
y = blank(0.6); place(y, drop(200, 600, 0.12, 0.7), 0); place(y, whoosh(0.4, 400, 1200, 0.5), 0.05); S["e_lob"] = y
y = blank(0.4); place(y, whoosh(0.25, 1000, 4000, 0.8), 0); place(y, metal(1800, 0.15) * 0.3, 0.12); S["e_slash"] = y
y = blank(0.6); place(y, filt(noise(0.5), "hp", 3500) * adsr(0.5, 0.03, 0.1, 0.6, 0.2) * 0.7, 0); place(y, chirp(2400, 1800, 0.3, 30, (2000, 4000)) * 0.3, 0.05); S["hiss"] = y
y = blank(0.9); place(y, thud(70, 28, 0.6), 0, 1.1); place(y, filt(noise(0.4), "lp", 600) * env(0.4, 0.003, 0.1) * 0.6, 0); place(y, metal(300, 0.3) * 0.3, 0.02); S["stomp"] = verb(y, 0.5, 0.2)
S["patch"] = verb(chiptone([79, 84, 88], 0.05, 0.14, "tri", 0.25), 0.4, 0.25)
y = blank(1.0); place(y, sweep(80, 1200, 0.5, "saw") * adsr(0.5, 0.3, 0.1, 0.7, 0.15) * 0.25, 0); t = tt(0.5); place(y, filt(noise(0.5) * (0.5 + 0.5 * np.sin(2 * np.pi * 30 * t)), "bp", (500, 5000)) * env(0.5, 0.1, 0.2) * 0.3, 0); place(y, thud(150, 60, 0.2) * 0.5, 0.45); S["spawn"] = verb(y, 0.6, 0.3)
y = blank(0.9); place(y, burst(0.04, 1500, 9000) * 0.6, 0); [place(y, burst(0.03, 1000 + k * 400, 6000 + k * 500) * 0.35, 0.02 + k * 0.035) for k in range(7)]; place(y, thud(220, 70, 0.25) * 0.6, 0); place(y, chiptone([60, 55, 48], 0.05, 0.1, "square", 0.15), 0.05); S["pop"] = verb(y, 0.4, 0.15)
# ---------------------------------------------------------------- bosses
y = blank(3.0); place(y, horn(38, 2.2, 900) * 0.6, 0); place(y, horn(45, 2.2, 900) * 0.4, 0.05); place(y, sweep(55, 55, 2.4, "saw", "lin") * adsr(2.4, 0.5, 0.5, 0.7, 0.6) * 0.2, 0); place(y, thud(80, 26, 0.9), 0, 0.9); place(y, thud(80, 26, 0.9), 1.0, 0.75); S["boss"] = verb(y, 1.1, 0.32)
y = blank(2.4); place(y, growl_voice(64, 2.0, 1100, 0.8), 0, 1.0); place(y, sweep(140, 70, 1.8, "saw") * adsr(1.8, 0.2, 0.5, 0.7, 0.5) * 0.25, 0); place(y, crack(0.8, 400, 3000, 8) * 0.2, 0.2); S["roar"] = verb(y, 1.2, 0.35)
y = blank(0.5); place(y, thud(180, 60, 0.2) * 0.8, 0); place(y, metal(520, 0.3) * 0.35, 0); place(y, burst(0.05, 1200, 7000) * 0.4, 0); S["boss_hit"] = y
y = blank(3.6); place(y, explosion(2.0, 40, 3200), 0); [place(y, explosion(0.7, 60, 2600) * 0.5, 0.4 + k * 0.35) for k in range(4)]; place(y, rumble(2.4, 180, 3) * env(2.4, 0.1, 0.9) * 0.6, 0.2); place(y, chiptone([72, 76, 79, 84, 88, 91], 0.07, 0.4, "square", 0.18), 1.8); S["boss_down"] = verb(y, 1.1, 0.3)
y = blank(1.6); place(y, thud(70, 22, 1.0), 0, 1.3); place(y, filt(noise(1.0), "lp", 700) * env(1.0, 0.003, 0.3) * 0.9, 0); place(y, crack(0.8, 300, 2500, 12) * 0.5, 0.02); S["slam"] = verb(y, 0.8, 0.25)
y = blank(1.6); place(y, sweep(200, 1400, 0.4, "saw") * adsr(0.4, 0.3, 0.2, 0.9, 0.05) * 0.2, 0); t = tt(1.1); place(y, filt(sweep(1300, 1200, 1.1, "saw", "lin") * (0.8 + 0.2 * np.sin(2 * np.pi * 50 * t)), "bp", (500, 5000)) * adsr(1.1, 0.01, 0.2, 0.85, 0.2) * 0.4, 0.4); S["sweep"] = verb(y, 0.5, 0.25)
y = blank(1.0); place(y, whoosh(0.8, 300, 2200, 0.8), 0); place(y, filt(noise(0.8), "lp", 1200) * adsr(0.8, 0.05, 0.2, 0.6, 0.2) * 0.4, 0); place(y, burst(0.04, 800, 4000) * 0.5, 0); S["missile"] = y
y = blank(1.0); place(y, sweep(200, 900, 0.15, "square") * env(0.15, 0.01, 0.1) * 0.3, 0); place(y, thud(140, 50, 0.4) * 0.8, 0.1); place(y, whoosh(0.7, 2000, 400, 0.6), 0.1); S["ringblast"] = verb(y, 0.6, 0.25)
y = blank(1.2); place(y, whoosh(1.0, 200, 2000, 1.0), 0); place(y, thud(90, 40, 0.4) * 0.6, 0.1); place(y, growl_voice(90, 0.8, 1000, 0.5) * 0.4, 0); S["charge"] = verb(y, 0.6, 0.25)
y = blank(2.0); place(y, sweep(60, 900, 1.8, "saw") * adsr(1.8, 1.5, 0.1, 0.9, 0.1) * 0.3, 0); place(y, filt(noise(1.8), "bp", (400, 3000)) * adsr(1.8, 1.4, 0.1, 0.8, 0.1) * 0.25, 0); S["nova_charge"] = verb(y, 0.8, 0.3)
y = blank(2.6); place(y, explosion(1.8, 40, 4200), 0); place(y, sweep(2000, 60, 1.2, "saw") * env(1.2, 0.002, 0.5) * 0.3, 0); place(y, rumble(2.0, 200, 4) * env(2.0, 0.05, 0.8) * 0.5, 0.1); S["nova_blast"] = verb(y, 1.1, 0.35)
y = blank(1.6); place(y, whoosh(0.8, 3000, 400, 0.9), 0); place(y, explosion(0.8, 70, 2400) * 0.8, 0.75); S["meteor"] = verb(y, 0.7, 0.25)
y = blank(2.0); place(y, sweep(80, 600, 1.2, "saw") * adsr(1.2, 0.4, 0.3, 0.7, 0.3) * 0.25, 0); place(y, chiptone([60, 63, 67, 70], 0.12, 0.3, "square", 0.18), 0.4); place(y, thud(100, 40, 0.4) * 0.6, 1.2); S["summon"] = verb(y, 1.0, 0.4)
y = blank(2.4); place(y, growl_voice(52, 2.0, 900, 0.9), 0, 1.0); place(y, sweep(400, 60, 2.0, "saw") * adsr(2.0, 0.1, 0.6, 0.6, 0.6) * 0.25, 0); place(y, explosion(1.0, 50, 2000) * 0.5, 0.2); S["enrage"] = verb(y, 1.2, 0.35)
# ---------------------------------------------------------------- pickups
y = blank(0.25); place(y, chiptone([88, 95], 0.05, 0.1, "square", 0.25), 0); S["coin"] = y
S["coins"] = verb(chiptone([84, 88, 91, 96, 100, 103], 0.035, 0.12, "square", 0.22), 0.4, 0.2)
y = blank(0.9); place(y, bell(mtof(96), 0.6, 1.4) * 0.4, 0); place(y, bell(mtof(103), 0.5, 1.4) * 0.3, 0.07); place(y, chiptone([91, 98, 103], 0.04, 0.15, "tri", 0.2), 0); S["gem"] = verb(y, 0.6, 0.3)
S["heart"] = verb(chiptone([72, 79, 84, 88, 91], 0.05, 0.22, "tri", 0.3), 0.6, 0.3)
y = blank(0.6); place(y, metal(1400, 0.15) * 0.35, 0); place(y, burst(0.05, 800, 4000) * 0.4, 0.05); place(y, metal(900, 0.15) * 0.3, 0.18); S["ammo"] = y
y = blank(0.8); place(y, chiptone([67, 72, 76, 79], 0.05, 0.2, "tri", 0.3), 0); place(y, filt(noise(0.4), "hp", 4000) * env(0.4, 0.02, 0.15) * 0.15, 0); S["medkit"] = verb(y, 0.5, 0.3)
y = blank(1.2); place(y, sweep(200, 1800, 0.5, "saw") * adsr(0.5, 0.2, 0.2, 0.8, 0.1) * 0.22, 0); place(y, chiptone([79, 84, 88, 91, 96], 0.04, 0.2, "square", 0.2), 0.35); S["power"] = verb(y, 0.7, 0.35)
y = blank(1.0); place(y, metal(700, 0.3) * 0.4, 0); place(y, metal(1100, 0.25) * 0.3, 0.12); place(y, chiptone([76, 83, 88], 0.06, 0.2, "square", 0.2), 0.25); S["gun"] = verb(y, 0.5, 0.25)
y = blank(0.7); place(y, wood(300, 0.2, 0.8), 0); place(y, crack(0.4, 400, 3000, 6) * 0.4, 0.02); place(y, burst(0.06, 500, 3000) * 0.4, 0); S["crate"] = y
# ---------------------------------------------------------------- flow
y = blank(1.4); place(y, chiptone([76, 81, 88], 0.08, 0.35, "square", 0.22), 0); place(y, bell(mtof(88), 0.9, 1.2) * 0.25, 0.16); S["check"] = verb(y, 0.7, 0.3)
y = blank(2.2); place(y, chiptone([72, 76, 79, 84, 79, 84, 88], 0.08, 0.25, "square", 0.22), 0); place(y, thud(110, 45, 0.5) * 0.6, 0.56); place(y, bell(mtof(96), 1.0, 1.2) * 0.2, 0.56); S["sector"] = verb(y, 0.8, 0.3)
y = blank(2.0); place(y, horn(50, 1.4, 1400) * 0.6, 0); place(y, horn(57, 1.4, 1400) * 0.4, 0.02); place(y, thud(90, 35, 0.6) * 0.7, 0); place(y, sweep(800, 1200, 0.6, "square") * env(0.6, 0.05, 0.3) * 0.1, 0.8); S["wave"] = verb(y, 0.9, 0.3)
y = blank(1.6); place(y, sweep(100, 500, 1.0, "saw") * adsr(1.0, 0.3, 0.3, 0.6, 0.3) * 0.2, 0); place(y, metal(300, 1.0) * 0.3, 0.1); place(y, thud(80, 40, 0.5) * 0.6, 1.0); place(y, chiptone([79, 86], 0.08, 0.2, "square", 0.18), 1.05); S["gate"] = verb(y, 0.8, 0.3)
y = blank(3.4); place(y, chiptone([67, 72, 76, 79, 84], 0.09, 0.3, "square", 0.25), 0); [place(y, brass(m, 1.4, 3000) * 0.18, 0.5) for m in (67, 72, 76, 79)]; place(y, thud(110, 45, 0.5) * 0.6, 0.5); place(y, chiptone([84, 88, 91, 96, 100, 103], 0.06, 0.25, "square", 0.15), 1.4); place(y, gong(98, 2.0, 0.25), 0.5); S["stage_clear"] = verb(y, 1.0, 0.32)
y = blank(0.6); place(y, metal(500, 0.35) * 0.5, 0); place(y, sweep(600, 300, 0.3, "square") * env(0.3, 0.005, 0.15) * 0.2, 0); S["core_hit"] = y
y = blank(1.2); [place(y, sweep(900, 600, 0.25, "square") * env(0.25, 0.005, 0.2) * 0.25, k * 0.3) for k in range(4)]; S["alarm"] = y
y = blank(0.7); place(y, sweep(1200, 1200, 0.12, "square", "lin") * env(0.12, 0.005, 0.1) * 0.25, 0); place(y, sweep(1200, 1200, 0.12, "square", "lin") * env(0.12, 0.005, 0.1) * 0.25, 0.2); S["warn"] = y
y = blank(1.6); place(y, sweep(800, 120, 1.2, "sine") * adsr(1.2, 0.05, 0.4, 0.6, 0.4) * 0.4, 0); place(y, filt(noise(1.2), "lp", 600) * adsr(1.2, 0.2, 0.3, 0.5, 0.4) * 0.3, 0); S["slowmo"] = verb(y, 1.0, 0.4)
S["combo"] = verb(chiptone([79, 83, 86, 91, 95, 98], 0.035, 0.12, "square", 0.25), 0.4, 0.22)
y = blank(3.4); place(y, whoosh(1.4, 200, 2400, 0.8), 0); place(y, choir([62, 69, 74, 78], 2.4, (600, 1100), 0.3), 0.6); place(y, chiptone([74, 78, 81, 86, 90, 93], 0.12, 0.5, "tri", 0.18), 0.9); place(y, gong(82, 2.6, 0.35), 0.9); S["world"] = verb(y, 1.2, 0.4)

src = open(os.path.join(HERE, "..", "src", "vault", "sound.ts"), encoding="utf-8").read()
arr = src[src.index("export const VAULT_SFX = ["): src.index("] as const;")]
names = re.findall(r'"([a-z0-9_]+)"', arr)
missing = [n for n in names if n not in S]
assert not missing, missing
only = sys.argv[2:] if len(sys.argv) > 2 else None
for n in names:
    if only and n not in only: continue
    write(n, S[n])
print("done:", len(names), "sounds")
