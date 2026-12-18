"""Afterglow Drive sound effects, synthesised from scratch (numpy + scipy; no samples, all original): the neon night
cars — a high-revving engine, the turbo's blow-off chirp, long drift squeals, the twin-tone horn, the light gates' flash,
the car wash's spray — plus the diamond chime that climbs as you sweep up a trail, the whoosh of a barrel roll, tire
screeches, crashes, glass, jumps and landings, every roof gun you fit (roof popper, rattle SMG, scatter blaster, neon
rifle, rocket rack, rail lance, tesla pole, flak burst, gatling, laser, the golden barrage), the neon gangs' guns and
rockets, bullet hits, armor clanks and ricochets, every bomb, explosions small and huge, the sky train's horn and
rumble, takedowns, wrecks, the jobs' pick-ups and rings, the gang radio, drones, thunder, the gang boss's arrival, its
cannon and its slam, job and stage fanfares and the menu sounds. The music is played live in the game
(src/after/music.ts).

The big sounds are stereo: a centred dry hit with two different reverb tails, one per ear, so they open up wide like a
surround mix; the jet sweeps from one side to the other. The game pans every sound by where it happens on screen.

usage: python scripts/gen_ag_audio.py [out-dir]          (default: public/audio/arcade)
  Files: sfx_ag_<name>.mp3. Needs ffmpeg on PATH or the imageio-ffmpeg package.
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
    """an oscillator following a frequency curve (one value per sample)"""
    ph = 2 * np.pi * np.cumsum(f) / SR
    if kind == "saw": return 2 * ((ph / (2 * np.pi)) % 1) - 1
    if kind == "square": return np.sign(np.sin(ph))
    if kind == "tri": return 2 * np.abs(2 * ((ph / (2 * np.pi)) % 1) - 1) - 1
    return np.sin(ph)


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
    t = tt(d)
    y = noise(d)
    out = np.zeros_like(y)
    steps = 24
    for k in range(steps):
        a, b = int(len(y) * k / steps), int(len(y) * (k + 1) / steps)
        f = f0 * (f1 / f0) ** (k / steps)
        out[a:b] = filt(y, "bp", (f * 0.6, f * 1.6))[a:b]
    return out * np.sin(np.pi * np.clip(t / d, 0, 1)) ** 1.5 * g


def mix(*parts):
    """add sounds of different lengths"""
    y = np.zeros(max(len(p) for p in parts))
    for p in parts: y[: len(p)] += p
    return y


def zap(f0, f1, d, kind="square"): return sweep(f0, f1, d, kind) * env(d, 0.001, d * 0.4)


def place(y, x, at, g=1.0):
    o = int(at * SR)
    if o >= len(y): return y
    k = min(len(x), len(y) - o)
    y[o:o + k] += x[:k] * g
    return y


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
    wl = fftconvolve(y, ir(size, 5200))[: len(y) + n_(size)]
    wr = fftconvolve(y, ir(size, 6400))[: len(y) + n_(size)]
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
    tmp = os.path.join(tempfile.gettempdir(), f"ag_{name}.wav")
    with wave.open(tmp, "wb") as w:
        w.setnchannels(ch); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    dst = os.path.join(OUT, f"sfx_ag_{name}.mp3")
    subprocess.run([ffmpeg(), "-y", "-hide_banner", "-loglevel", "error", "-i", tmp, "-codec:a", "libmp3lame", "-b:a", "128k" if ch == 2 else "96k", "-ac", str(ch), dst], check=True)
    os.remove(tmp)
    print("sfx", name, "stereo" if ch == 2 else "mono", round(y.shape[-1] / SR, 2), "s", flush=True)


def arp(ms, step, d, kind="synth", g=0.45):
    y = blank(step * len(ms) + d)
    for i, m in enumerate(ms): place(y, (synth(m, d) if kind == "synth" else bell(mtof(m), d, 1.2)) * g, i * step)
    return y


# ---------------------------------------------------------------- car sounds
def explosion(d, low=70, bright=2600):
    y = blank(d)
    place(y, thud(low * 1.8, low * 0.5, d * 0.6), 0, 1.2)
    place(y, filt(noise(d), "lp", bright) * env(d, 0.002, d * 0.3), 0, 1.0)
    place(y, filt(noise(d), "lp", 400) * env(d, 0.01, d * 0.5), 0.02, 0.8)
    for _ in range(6): place(y, burst(0.05, 1500, 7000, 0.001, 0.02) * 0.3, 0.05 + RNG.random() * d * 0.4)
    return y


def crunch(d, n=8, f=520):
    """car metal folding: clattering bursts, a ringing panel and a low body hit"""
    y = blank(d)
    for i in range(n): place(y, burst(0.04, 500, 6000, 0.0005, 0.014) * (0.5 + RNG.random() * 0.5), i * d * 0.06 + RNG.random() * 0.012)
    place(y, metal(f, d * 0.7) * 0.35, 0)
    place(y, thud(150, 45, d * 0.6) * 0.9, 0)
    return y


def glass(d, n=10, g=0.2):
    y = blank(d)
    for _ in range(n): place(y, bell(2200 + RNG.random() * 3800, 0.22, 1.6) * g, RNG.random() * d * 0.4)
    place(y, burst(0.08, 3000, 11000, 0.0005, 0.03) * 0.6, 0)
    return y


def engine(d, r0, r1, cyl=4, grit=0.25):
    """an engine: firing pulses at the rpm (r0 to r1 in revs per second) through an exhaust filter"""
    t = tt(d)
    rpm = r0 + (r1 - r0) * np.clip(t / (d * 0.7), 0, 1) ** 0.8
    f = rpm * cyl / 2
    y = osc(f, "saw") * 0.6 + osc(f * 0.5, "square") * 0.25 + filt(noise(d), "lp", 900) * grit * osc(f, "sine")
    return filt(np.tanh(y * 2.2), "lp", 1800)


def gunshot(d=0.18, body=180, hi=7000, crack=0.012, tail=0.06, g_body=0.9):
    y = blank(d)
    place(y, burst(d, 1200, hi, 0.0003, crack), 0, 1.0)
    place(y, thud(body * 2.2, body * 0.6, d * 0.8) * g_body, 0)
    place(y, filt(noise(d), "lp", 1600) * env(d, 0.001, tail) * 0.5, 0.002)
    return y


S = {}
# sirens and the car
t = tt(1.6); f = np.where((t // 0.4) % 2 < 1, 1020.0, 760.0)
y = filt(osc(f, "saw") * 0.6 + osc(f, "square") * 0.25 + osc(f * 2, "sine") * 0.15, "bp", (400, 4200)) * adsr(1.6, 0.06, 0.4, 0.95, 0.2)
S["siren"] = verb(y, 0.6, 0.2)
t = tt(0.6); f = 560 + 900 * (0.5 - 0.5 * np.cos(2 * np.pi * t / 0.2))
y = filt(osc(f, "saw") * 0.6 + osc(f, "square") * 0.3, "bp", (380, 4000)) * adsr(0.6, 0.01, 0.3, 0.9, 0.1); S["whoop"] = verb(y, 0.4, 0.18)
y = engine(1.1, 30, 150, 6, 0.3) * adsr(1.1, 0.03, 0.4, 0.95, 0.25); place(y, filt(noise(1.1), "bp", (300, 2400)) * adsr(1.1, 0.05, 0.3, 0.6, 0.3) * 0.25, 0); place(y, burst(0.05, 400, 3000, 0.001, 0.02) * 0.4, 0.02); S["rev"] = y
t = tt(0.55); f = 1400 + 260 * np.sin(2 * np.pi * 17 * t) + 120 * np.sin(2 * np.pi * 5.3 * t)
y = osc(f, "tri") * 0.35 + filt(noise(0.55), "bp", (1500, 5000)) * 0.6
S["skid"] = filt(y, "bp", (700, 6000)) * adsr(0.55, 0.03, 0.2, 0.85, 0.15)
S["crash"] = verb(crunch(0.55) + glass(0.55, 5, 0.12), 0.45, 0.18)
y = blank(1.5); place(y, crunch(1.0, 14, 380) * 1.2, 0); place(y, glass(0.8, 14, 0.16), 0.04); place(y, thud(90, 28, 0.7) * 1.1, 0); place(y, crunch(0.4, 5, 620) * 0.6, 0.35)
S["crash_big"] = wide(y, 0.9, 0.28)
t = tt(0.7); y = filt(noise(0.7), "bp", (900, 5200)) * (0.6 + 0.4 * np.sin(2 * np.pi * 23 * t)) * adsr(0.7, 0.02, 0.2, 0.8, 0.2); place(y, metal(880, 0.5) * 0.18, 0); S["scrape"] = y
y = blank(0.9); [place(y, filt(sweep(m * 0.97, m, 0.75, "saw", "lin") + sweep(m * 1.004, m * 1.004, 0.75, "square", "lin") * 0.5, "bp", (140, 2200)) * adsr(0.75, 0.03, 0.15, 0.9, 0.12) * 0.45, 0) for m in (415, 523)]; place(y, filt(noise(0.12), "bp", (300, 2500)) * env(0.12, 0.002, 0.05) * 0.25, 0); S["horn"] = verb(y, 0.5, 0.2)
S["glass"] = glass(0.75, 12, 0.22)
y = blank(0.7); place(y, whoosh(0.5, 400, 2400, 0.7), 0); place(y, engine(0.5, 60, 110, 8) * env(0.5, 0.01, 0.25) * 0.5, 0); S["jump"] = y
y = blank(0.7); place(y, thud(130, 38, 0.45) * 1.3, 0); place(y, burst(0.18, 150, 2600, 0.001, 0.05) * 0.6, 0); place(y, metal(300, 0.35) * 0.12, 0.03); place(y, sweep(260, 180, 0.2, "tri") * env(0.2, 0.01, 0.1) * 0.1, 0.12); S["land"] = verb(y, 0.4, 0.15)

# your guns (short: fast guns retrigger them)
S["pistol"] = verb(mix(gunshot(0.2, 210, 7600, 0.012, 0.05), metal(1400, 0.06) * 0.04), 0.3, 0.14)
S["smg"] = gunshot(0.1, 250, 7400, 0.007, 0.025, 0.75)
y = blank(0.55); place(y, gunshot(0.45, 100, 5800, 0.032, 0.15, 1.35), 0); [place(y, burst(0.03, 2000, 8000, 0.0005, 0.01) * 0.25, 0.01 + RNG.random() * 0.06) for _ in range(8)]; place(y, metal(380, 0.14) * 0.12, 0.26); place(y, metal(520, 0.1) * 0.1, 0.33); S["shotgun"] = verb(y, 0.5, 0.18)
S["rifle"] = verb(mix(gunshot(0.26, 160, 8200, 0.014, 0.08, 1.15), burst(0.02, 4000, 12000, 0.0002, 0.004) * 0.4), 0.35, 0.16)
S["rocket"] = verb(y, 0.45, 0.15)
y = blank(0.6); place(y, sweep(300, 2400, 0.12, "saw") * env(0.12, 0.08, 0.05) * 0.2, 0); place(y, burst(0.1, 1000, 12000, 0.0003, 0.02) * 1.2, 0.11); place(y, zap(3600, 300, 0.4, "saw") * 0.35, 0.11); place(y, thud(220, 50, 0.3) * 0.8, 0.11); S["rail"] = verb(y, 0.6, 0.2)
y = blank(0.35); [place(y, zap(2400 + RNG.random() * 2400, 300 + RNG.random() * 400, 0.05, "square") * 0.3 + burst(0.05, 2500, 10000, 0.0003, 0.008) * 0.6, i * 0.035 + RNG.random() * 0.01) for i in range(8)]; S["tesla"] = verb(y, 0.3, 0.15)
y = blank(0.45); place(y, gunshot(0.2, 130, 5000, 0.014, 0.05), 0); place(y, explosion(0.3, 120, 3500) * 0.5, 0.12); S["burst"] = verb(y, 0.4, 0.18)
S["minigun"] = gunshot(0.07, 280, 7200, 0.005, 0.018, 0.7) + filt(noise(0.07), "bp", (300, 900)) * env(0.07, 0.001, 0.03) * 0.25
t = tt(0.22); y = (osc(1600 + 80 * np.sin(2 * np.pi * 40 * t), "saw") * 0.4 + osc(3200, "sine") * 0.2) * adsr(0.22, 0.005, 0.1, 0.9, 0.05); y += filt(noise(0.22), "hp", 4000) * 0.25 * adsr(0.22, 0.005, 0.1, 0.8, 0.05); S["laser"] = filt(y, "bp", (500, 9000))
y = blank(1.6); [place(y, burst(0.04, 300, 4000, 0.001, 0.02) * 0.6, i * 0.09) for i in range(10)]; [place(y, whoosh(0.5, 2600, 500, 0.6), i * 0.09) for i in range(10)]; place(y, sweep(200, 1600, 0.8, "saw") * adsr(0.8, 0.6, 0.1, 0.9, 0.1) * 0.12, 0); [place(y, explosion(0.5, 80) * 0.45, 0.6 + i * 0.12 + RNG.random() * 0.05) for i in range(6)]
S["barrage"] = verb(y, 0.8, 0.22)

# the gang's guns, hits
S["enemy_shot"] = verb(filt(gunshot(0.2, 170, 5000, 0.014, 0.05), "lp", 4200), 0.35, 0.18)
y = blank(0.4); [place(y, filt(gunshot(0.12, 200, 5200, 0.009, 0.03), "lp", 4500) * (1 - i * 0.12), i * 0.085) for i in range(3)]; S["enemy_mg"] = verb(y, 0.35, 0.16)
y = blank(0.8); place(y, burst(0.06, 300, 3000, 0.001, 0.03) * 0.7, 0); place(y, whoosh(0.7, 1800, 400, 0.9), 0.02); t = tt(0.7); place(y, filt(noise(0.7), "bp", (2000, 6000)) * env(0.7, 0.05, 0.3) * 0.3, 0.02); S["enemy_rocket"] = verb(y, 0.5, 0.18)
t = tt(0.45); y = osc(3400 - 1500 * t / 0.45 + 200 * np.sin(2 * np.pi * 11 * t), "sine") * env(0.45, 0.002, 0.16) * 0.4; place(y, burst(0.02, 3000, 10000, 0.0003, 0.006) * 0.8, 0); S["ricochet"] = verb(y, 0.3, 0.2)
y = blank(0.14); place(y, burst(0.06, 800, 6000, 0.0003, 0.01), 0); place(y, thud(320, 120, 0.08) * 0.6, 0); S["hit"] = y
y = blank(0.35); place(y, metal(760 + RNG.random() * 60, 0.3) * 0.6, 0); place(y, burst(0.04, 1500, 8000, 0.0003, 0.01) * 0.8, 0); place(y, thud(260, 90, 0.1) * 0.5, 0); S["hit_armor"] = y

# bombs
S["throw"] = whoosh(0.32, 500, 2200, 0.9)
y = blank(0.5); place(y, metal(330, 0.4) * 0.5, 0); place(y, thud(160, 60, 0.15) * 0.8, 0); place(y, metal(510, 0.2) * 0.25, 0.12); S["drop"] = y
y = blank(0.8); place(y, gunshot(0.3, 130, 6000, 0.02, 0.06, 1.2), 0); place(y, filt(noise(0.6), "hp", 2500) * adsr(0.6, 0.01, 0.2, 0.6, 0.3) * 0.4, 0.04); S["pop"] = y
y = blank(1.6); place(y, sweep(5000, 60, 0.9, "square") * env(0.9, 0.001, 0.4) * 0.35, 0); t = tt(1.4); place(y, osc(60 + 0 * t, "saw") * adsr(1.4, 0.05, 0.4, 0.5, 0.6) * 0.35 * (0.6 + 0.4 * np.sin(2 * np.pi * 9 * t)), 0.05); [place(y, burst(0.03, 3000, 12000, 0.0003, 0.008) * 0.5, RNG.random() * 0.9) for _ in range(16)]; place(y, thud(120, 30, 0.6), 0)
S["emp"] = wide(y, 1.0, 0.35)
y = blank(1.8); place(y, thud(90, 22, 1.1) * 1.4, 0); place(y, whoosh(1.0, 200, 3000, 0.7), 0.02); place(y, filt(noise(1.4), "lp", 600) * env(1.4, 0.005, 0.4) * 0.8, 0); place(y, burst(0.2, 100, 1800, 0.001, 0.06) * 0.7, 0)
S["shock"] = wide(y, 1.1, 0.35)
t = tt(1.2); y = filt(noise(1.2), "bp", (200, 2600)) * adsr(1.2, 0.08, 0.3, 0.75, 0.4) * (0.75 + 0.25 * np.sin(2 * np.pi * 13 * t + np.sin(2 * np.pi * 3 * t))); place(y, whoosh(0.5, 300, 2000, 0.7), 0); [place(y, burst(0.02, 1500, 6000, 0.0005, 0.006) * 0.3, RNG.random() * 1.1) for _ in range(20)]; S["flame"] = verb(y, 0.5, 0.18)
y = blank(0.2); place(y, sweep(2600, 2600, 0.11, "square", "lin") * adsr(0.11, 0.003, 0.05, 0.8, 0.02) * 0.35, 0); S["beep"] = filt(y, "bp", (800, 6000))
t = tt(2.4); f = 900 * (1.25 - 0.55 * np.clip(t / 2.4, 0, 1)); a = np.exp(-((t - 1.0) / 0.55) ** 2)
y = filt(noise(2.4), "bp", (300, 5000)) * a * 0.8 + osc(f * 3, "saw") * a * 0.06 + filt(noise(2.4), "lp", 300) * a * 0.5
pan = np.clip((t - 0.2) / 1.8, 0, 1) * np.pi / 2
S["jet"] = np.stack([y * np.cos(pan), y * np.sin(pan)])
t = tt(1.3); y = osc(3200 * np.exp(-t * 1.1) + 300, "sine") * adsr(1.3, 0.2, 0.4, 0.9, 0.08) * 0.4 + filt(noise(1.3), "bp", (1500, 5000)) * adsr(1.3, 0.3, 0.3, 0.6, 0.1) * 0.12; S["whistle"] = y
S["boom"] = verb(explosion(1.0, 70, 2800), 0.7, 0.22)
y = blank(2.6); place(y, explosion(2.0, 50, 2200) * 1.2, 0); place(y, thud(70, 18, 1.6) * 1.2, 0); place(y, filt(noise(2.2), "lp", 300) * adsr(2.2, 0.05, 0.7, 0.5, 1.0) * 0.8, 0.05); [place(y, burst(0.08, 400, 5000, 0.001, 0.03) * 0.35, 0.2 + RNG.random() * 1.4) for _ in range(14)]
S["boom_big"] = wide(y, 1.4, 0.38)
y = blank(1.5); [place(y, explosion(0.45, 90 + RNG.random() * 40, 3200) * (0.55 + RNG.random() * 0.4), i * 0.13 + RNG.random() * 0.05) for i in range(7)]; S["cluster"] = verb(y, 0.7, 0.22)

# flow: takedowns, wrecks, missions
y = blank(1.4); place(y, crunch(0.6, 10, 420), 0); place(y, thud(110, 35, 0.6) * 1.3, 0); place(y, explosion(0.8, 80) * 0.6, 0.05); place(y, arp([79, 84, 88, 91], 0.05, 0.35, "bell", 0.28), 0.18)
S["takedown"] = wide(y, 0.9, 0.3)
y = blank(2.0); place(y, crunch(0.9, 12, 360) * 1.1, 0); place(y, glass(0.8, 10, 0.15), 0.02); place(y, explosion(1.2, 60) * 0.8, 0.1); place(y, sweep(600, 120, 0.9, "saw") * adsr(0.9, 0.02, 0.4, 0.6, 0.3) * 0.12, 0.4)
S["wrecked"] = wide(y, 1.1, 0.32)
y = blank(1.1); place(y, whoosh(0.6, 300, 2600, 0.6), 0); place(y, S["whoop"][: n_(0.5)] * 0.6, 0.35); place(y, arp([67, 74, 79], 0.06, 0.3, "bell", 0.3), 0.4); S["respawn"] = y
y = blank(0.7); place(y, bell(mtof(88), 0.5, 1.2) * 0.4, 0); place(y, bell(mtof(95), 0.5, 1.2) * 0.35, 0.08); place(y, sweep(800, 1600, 0.15, "tri") * env(0.15, 0.01, 0.06) * 0.15, 0); S["checkpoint"] = verb(y, 0.5, 0.22)
y = blank(0.9); place(y, thud(160, 70, 0.2) * 0.8, 0); place(y, metal(240, 0.25) * 0.3, 0); place(y, arp([72, 76, 79, 84], 0.06, 0.3, "bell", 0.35), 0.15); S["pickup"] = verb(y, 0.4, 0.2)
y = blank(1.2); [place(y, brass(m, 0.6) * 0.35, 0.05) for m in (67, 71, 74)]; [place(y, brass(m, 0.7) * 0.35, 0.3) for m in (72, 76, 79)]; place(y, bell(mtof(96), 0.5) * 0.15, 0.3); S["deliver"] = verb(y, 0.6, 0.24)
y = blank(0.1); place(y, burst(0.02, 2500, 8000, 0.0003, 0.004) * 0.6, 0); place(y, metal(2400, 0.05) * 0.25, 0); S["tick"] = y
y = blank(1.2)
for i in range(int(1.15 * 18)): place(y, mix(metal(1250 + (i % 2) * 18, 0.12) * 0.4, burst(0.01, 2000, 7000, 0.0003, 0.003) * 0.3), i / 18)
S["alarm"] = verb(y * adsr(1.2, 0.01, 0.4, 1.0, 0.1), 0.4, 0.18)
y = blank(0.9); [place(y, filt(sweep(f, f, 0.2, "saw", "lin"), "bp", (300, 3000)) * adsr(0.2, 0.01, 0.1, 0.9, 0.03) * 0.5, i * 0.22) for i, f in enumerate((880, 660, 880, 660))]; S["warn"] = y
y = blank(0.45); place(y, filt(noise(0.08), "hp", 1500) * env(0.08, 0.001, 0.04) * 0.6, 0); place(y, filt(sweep(1200, 1200, 0.06, "square", "lin"), "bp", (600, 3000)) * 0.25, 0.07); place(y, filt(noise(0.3), "bp", (1000, 4000)) * adsr(0.3, 0.01, 0.1, 0.3, 0.15) * 0.25, 0.13); S["radio"] = y
t = tt(1.8); bl = (0.5 + 0.5 * np.cos(2 * np.pi * 12 * t)) ** 6
y = filt(noise(1.8), "lp", 700) * bl * 0.9 + filt(noise(1.8), "bp", (2500, 6000)) * 0.08 + osc(np.full(n_(1.8), 2900.0), "sine") * 0.025 + osc(np.full(n_(1.8), 48.0), "saw") * bl * 0.25
S["chopper"] = np.stack([y, np.roll(y, n_(0.012))]) * adsr(1.8, 0.3, 0.4, 1.0, 0.4)

# the boss and the sky
y = blank(2.6); place(y, brass(34, 2.2, 800) * 0.9, 0); place(y, brass(41, 2.2, 800) * 0.6, 0); place(y, brass(46, 1.8, 1100) * 0.35, 0.5); place(y, sweep(52, 34, 2.4) * adsr(2.4, 0.2, 0.6, 0.8, 0.4) * 0.7, 0); place(y, thud(80, 24, 0.9), 0, 0.9); place(y, thud(80, 24, 0.9), 0.95, 0.75); place(y, thud(80, 24, 0.9), 1.6, 0.6)
S["boss"] = wide(y, 1.2, 0.32)
y = blank(1.8); place(y, explosion(1.3, 45, 1800) * 1.1, 0); place(y, thud(60, 20, 1.1) * 1.4, 0); place(y, burst(0.1, 300, 4000, 0.0005, 0.03) * 0.8, 0)
S["cannon"] = wide(y, 1.2, 0.34)
y = blank(1.6); place(y, thud(60, 16, 1.2) * 1.6, 0); place(y, crunch(0.5, 8, 260) * 0.7, 0); place(y, filt(noise(1.2), "lp", 380) * env(1.2, 0.003, 0.4), 0); [place(y, burst(0.06, 200, 2500, 0.001, 0.02) * 0.35, 0.1 + RNG.random() * 0.6) for _ in range(10)]
S["slam"] = wide(y, 1.1, 0.32)
y = blank(3.2); place(y, burst(0.25, 300, 9000, 0.001, 0.06) * 1.2, 0); t = tt(3.0); rum = filt(noise(3.0), "lp", 220) * adsr(3.0, 0.08, 1.0, 0.5, 1.4) * (0.6 + 0.4 * filt(np.abs(noise(3.0)), "lp", 6))
place(y, rum * 1.3, 0.06); place(y, thud(70, 25, 1.4) * 0.8, 0.04); S["thunder"] = wide(y, 1.5, 0.4)

# mission and stage stingers, menus
y = blank(1.1); place(y, whoosh(0.4, 400, 2400, 0.5), 0); [place(y, brass(m, 0.22, 2600) * 0.45, 0.1 + i * 0.11) for i, m in enumerate((57, 60, 62, 63))]; place(y, brass(64, 0.5) * 0.5, 0.56); place(y, brass(69, 0.5) * 0.35, 0.56); place(y, thud(120, 50, 0.3) * 0.7, 0.56); S["phase"] = verb(y, 0.6, 0.2)
S["phase_clear"] = verb(arp([69, 72, 74, 76, 79, 81], 0.07, 0.32, "synth", 0.45), 0.5, 0.2)
y = blank(2.8); place(y, arp([57, 60, 64, 67, 69, 72], 0.08, 0.3), 0); [place(y, brass(m, 1.4, 3200) * 0.38, 0.55) for m in (69, 72, 76, 81)]; place(y, thud(110, 45, 0.5) * 0.8, 0.55); [place(y, bell(mtof(93 + k * 3), 0.5, 1.3) * 0.12, 0.6 + k * 0.08) for k in range(6)]; place(y, engine(0.7, 20, 95, 8) * adsr(0.7, 0.05, 0.3, 0.9, 0.2) * 0.25, 1.3)
S["stage_clear"] = wide(y, 1.0, 0.3)
S["fail"] = verb(arp([63, 60, 56, 51], 0.12, 0.35, "synth", 0.45), 0.5, 0.2)
y = blank(1.4); place(y, engine(0.7, 18, 90, 8) * adsr(0.7, 0.05, 0.3, 0.9, 0.2) * 0.6, 0); place(y, S["horn"] * 0.4, 0.1); place(y, brass(57, 0.55) * 0.5, 0.6); place(y, brass(64, 0.55) * 0.4, 0.6); place(y, thud(130, 45, 0.3) * 0.8, 0.6); S["start"] = verb(y, 0.5, 0.2)
y = blank(0.4); [place(y, sweep(mtof(m), mtof(m) * 1.02, 0.07, "square", "lin") * env(0.07, 0.002, 0.04) * 0.25, i * 0.045) for i, m in enumerate((84, 88, 91, 96))]; S["combo"] = filt(y, "lp", 6000)
y = blank(0.06); place(y, burst(0.02, 2000, 8000, 0.0005, 0.005), 0, 0.5); place(y, sweep(1600, 900, 0.04, "sine") * env(0.04, 0.001, 0.015) * 0.3, 0); S["tap"] = y
S["open"] = whoosh(0.3, 450, 2600, 0.7)
y = blank(0.6); place(y, metal(1500, 0.12) * 0.3, 0); place(y, bell(mtof(91), 0.4) * 0.4, 0.05); place(y, bell(mtof(96), 0.45) * 0.4, 0.12); S["buy"] = y
S["upgrade"] = verb(arp([67, 72, 76, 79, 84, 88], 0.05, 0.22), 0.4, 0.2)
y = blank(0.45); place(y, metal(420, 0.25) * 0.4, 0.0); place(y, burst(0.03, 1000, 6000, 0.0005, 0.008) * 0.6, 0); place(y, metal(640, 0.18) * 0.3, 0.09); place(y, burst(0.03, 1000, 6000, 0.0005, 0.008) * 0.5, 0.09); S["equip"] = y
S["whoosh"] = whoosh(0.32, 280, 1900, 0.8)

# pickups
y = blank(0.3); place(y, bell(mtof(93), 0.22, 1.3) * 0.45, 0); place(y, bell(mtof(100), 0.22, 1.3) * 0.35, 0.05); S["coin"] = y
y = blank(0.6); [place(y, filt(noise(0.04), "bp", (2000, 7000)) * env(0.04, 0.002, 0.012) * 0.4, i * 0.03) for i in range(6)]; place(y, bell(mtof(91), 0.35) * 0.35, 0.12); place(y, bell(mtof(98), 0.35) * 0.3, 0.18); S["cash"] = y
S["heart"] = verb(arp([72, 76, 79, 84, 88, 91], 0.07, 0.45, "bell", 0.45), 0.5, 0.25)
y = blank(0.8); [place(y, mix(metal(1800, 0.04) * 0.3, burst(0.015, 2000, 7000, 0.0003, 0.004) * 0.3), i * 0.06) for i in range(5)]; place(y, arp([76, 81, 88], 0.06, 0.35, "bell", 0.3), 0.32); S["repair"] = y
y = arp([62, 66, 69, 74, 78, 81, 86], 0.04, 0.14); place(y, whoosh(0.3, 600, 3200, 0.35), 0); S["power"] = y
t = tt(0.9); y = sum(osc(np.full(n_(0.9), mtof(m)) * (1 + 0.004 * np.sin(2 * np.pi * 5 * t)), "sine") * 0.2 for m in (76, 83, 88, 95)) * adsr(0.9, 0.08, 0.3, 0.6, 0.3); place(y, sweep(400, 2400, 0.4, "tri") * env(0.4, 0.05, 0.15) * 0.2, 0); S["shield"] = verb(y, 0.6, 0.3)
y = blank(1.0); place(y, whoosh(0.8, 300, 3200, 0.9), 0); place(y, filt(noise(0.9), "lp", 300) * adsr(0.9, 0.05, 0.3, 0.6, 0.3) * 0.6, 0); place(y, engine(0.8, 70, 120, 8) * env(0.8, 0.01, 0.35) * 0.35, 0); S["nitro"] = y
y = blank(0.6); place(y, thud(170, 70, 0.2) * 0.8, 0); place(y, metal(560, 0.2) * 0.3, 0); place(y, arp([74, 79, 86], 0.05, 0.25, "bell", 0.3), 0.12); S["crate"] = y

# on foot, stealing and the heat
y = blank(0.12); place(y, filt(noise(0.05), "bp", (200, 2400)) * env(0.05, 0.001, 0.016) * 0.8, 0); place(y, thud(150, 70, 0.06) * 0.5, 0); S["step"] = y
y = blank(0.3); place(y, whoosh(0.22, 300, 1400, 0.5), 0); place(y, filt(noise(0.04), "bp", (300, 2600)) * env(0.04, 0.001, 0.012) * 0.6, 0); S["hop"] = y
y = blank(0.35); place(y, thud(140, 50, 0.22) * 1.0, 0); place(y, filt(noise(0.12), "bp", (200, 2400)) * env(0.12, 0.001, 0.04) * 0.6, 0); S["land_foot"] = y
y = blank(0.5); place(y, metal(240, 0.22) * 0.25, 0); place(y, thud(110, 50, 0.2) * 1.1, 0); place(y, burst(0.03, 600, 4000, 0.0005, 0.01) * 0.6, 0); place(y, metal(1800, 0.05) * 0.1, 0.02); S["door"] = verb(y, 0.3, 0.12)
y = blank(1.1); place(y, glass(0.5, 8, 0.18), 0); place(y, metal(300, 0.25) * 0.3, 0.12); place(y, thud(120, 50, 0.2), 0.14)
t = tt(0.45); place(y, filt(osc(260 + 140 * np.sin(np.pi * np.clip(t / 0.45, 0, 1)), "saw"), "bp", (300, 2600)) * adsr(0.45, 0.03, 0.2, 0.7, 0.12) * 0.25, 0.3)
S["jack"] = verb(y, 0.4, 0.16)
y = blank(1.3); [place(y, burst(0.02, 3000, 11000, 0.0003, 0.005) * 0.5, RNG.random() * 0.25) for _ in range(7)]
for i in range(3): place(y, engine(0.16, 6, 9, 4, 0.5) * env(0.16, 0.01, 0.08) * 0.5, 0.25 + i * 0.17)
place(y, engine(0.7, 12, 60, 8) * adsr(0.7, 0.02, 0.3, 0.8, 0.25) * 0.8, 0.75); S["ignite"] = y
t = tt(0.32); y = filt(osc(300 * np.exp(-t * 2) + 90, "saw"), "bp", (250, 2200)) * env(0.32, 0.01, 0.12) * 0.45; place(y, thud(220, 90, 0.1) * 0.5, 0); S["hurt"] = y
y = blank(2.6); place(y, thud(90, 25, 0.8) * 1.2, 0); [place(y, synth(m, 0.7, 1800) * 0.35, 0.35 + i * 0.32) for i, m in enumerate((55, 51, 48, 43))]; place(y, filt(noise(1.6), "lp", 500) * adsr(1.6, 0.4, 0.5, 0.5, 0.6) * 0.3, 0.3)
S["wasted"] = wide(y, 1.2, 0.34)
t = tt(1.4); y = filt(noise(1.4), "bp", (2500, 9000)) * adsr(1.4, 0.05, 0.3, 0.8, 0.3) * (0.8 + 0.2 * np.sin(2 * np.pi * 7 * t)); place(y, arp([72, 76, 79, 84], 0.06, 0.3, "bell", 0.3), 1.0); S["paint"] = y
t = tt(0.9); f = 700 + 500 * np.sin(np.pi * np.clip(t / 0.9, 0, 1)) + 40 * np.sin(2 * np.pi * 7 * t)
y = filt(osc(f, "saw") * 0.6 + osc(f * 1.5, "sine") * 0.25, "bp", (500, 3800)) * adsr(0.9, 0.04, 0.3, 0.7, 0.25) * 0.5
t2 = tt(0.7); f2 = 900 + 400 * np.sin(np.pi * np.clip(t2 / 0.7, 0, 1)); y2 = filt(osc(f2, "saw"), "bp", (600, 4200)) * adsr(0.7, 0.04, 0.2, 0.6, 0.2) * 0.35
place(y, y2, 0.15); S["scream"] = verb(y, 0.5, 0.2)
y = blank(1.2); [place(y, mix(sweep(mtof(m), mtof(m), 0.14, "square", "lin") * env(0.14, 0.003, 0.08) * 0.3, metal(mtof(m) * 2, 0.1) * 0.08), i * 0.12) for i, m in enumerate((76, 79, 83, 88))]; place(y, S["whoop"] * 0.45, 0.45); S["wanted"] = verb(y, 0.4, 0.18)
y = blank(1.2); place(y, arp([84, 81, 79, 76, 72], 0.08, 0.4, "bell", 0.3), 0); place(y, whoosh(0.6, 2400, 400, 0.4), 0.2); S["cleared"] = verb(y, 0.6, 0.26)
t = tt(1.0); cl = (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 14 * t))) * 0.6
y = filt(noise(1.0), "bp", (300, 2600)) * cl * 0.5 + filt(noise(1.0), "lp", 160) * 0.8 + engine(1.0, 16, 18, 12, 0.4) * 0.35
S["track"] = y * adsr(1.0, 0.05, 0.3, 1.0, 0.05)

# the armored train
t = tt(2.0); cl = np.zeros(n_(2.0))
for k in range(8): place(cl, mix(thud(200, 90, 0.08) * 0.9, burst(0.04, 800, 5000, 0.0005, 0.012) * 0.4), k * 0.25 + (0.07 if k % 2 else 0))
y = filt(noise(2.0), "lp", 240) * 0.8 + cl + metal(180, 2.0) * 0.03
S["train"] = np.stack([y, np.roll(y, n_(0.015))]) * adsr(2.0, 0.2, 0.4, 1.0, 0.2)
y = blank(2.2); [place(y, filt(osc(np.full(n_(1.6), mtof(m)), "saw") + osc(np.full(n_(1.6), mtof(m) * 1.004), "square") * 0.4, "bp", (150, 2200)) * adsr(1.6, 0.06, 0.4, 0.9, 0.4) * 0.3, 0) for m in (51, 55, 58)]
S["train_horn"] = wide(y, 1.3, 0.36)


# the sports car itself: the turbo's blow-off, the speed camera, a long drift squeal, the car wash
t = tt(0.42); y = filt(noise(0.42), "bp", (2500, 9000)) * adsr(0.42, 0.004, 0.12, 0.5, 0.2); f = 2400 - 1600 * t / 0.42
place(y, osc(f, "sine") * env(0.42, 0.003, 0.12) * 0.25, 0); S["bov"] = verb(y * (1 - 0.6 * t / 0.42), 0.3, 0.12)
y = blank(0.6); place(y, burst(0.012, 2000, 9000, 0.0003, 0.004) * 0.6, 0); place(y, metal(1700, 0.06) * 0.25, 0.01); place(y, burst(0.02, 900, 5000, 0.0005, 0.008) * 0.5, 0.07)
place(y, sweep(3200, 1800, 0.25, "sine") * env(0.25, 0.002, 0.1) * 0.12, 0.1); S["camera"] = verb(y, 0.35, 0.14)
t = tt(1.3); f = 1150 + 180 * np.sin(2 * np.pi * 9 * t) + 90 * np.sin(2 * np.pi * 3.1 * t)
y = osc(f, "tri") * 0.32 + filt(noise(1.3), "bp", (1300, 5200)) * 0.65; S["squeal"] = filt(y, "bp", (700, 6500)) * adsr(1.3, 0.05, 0.2, 0.85, 0.35)
t = tt(2.2); spray = filt(noise(2.2), "bp", (2200, 11000)) * adsr(2.2, 0.1, 0.5, 0.75, 0.6) * (0.75 + 0.25 * np.sin(2 * np.pi * 9 * t))
brush = filt(noise(2.2), "bp", (180, 1400)) * adsr(2.2, 0.2, 0.5, 0.8, 0.6) * (0.6 + 0.4 * np.sin(2 * np.pi * 3.2 * t)) ** 2 * 0.7
y = spray + brush; place(y, arp([79, 84, 88, 91, 96], 0.07, 0.35, "bell", 0.22), 1.5); S["wash"] = wide(y, 0.9, 0.3)
# the start: a key twist, the engine catching and revving twice, a synth stab
y = blank(1.7); place(y, burst(0.03, 900, 5000, 0.0005, 0.01) * 0.5, 0); place(y, engine(0.5, 20, 60, 6, 0.35) * adsr(0.5, 0.02, 0.2, 0.8, 0.15) * 0.5, 0.08)
place(y, engine(0.45, 40, 170, 6, 0.3) * adsr(0.45, 0.02, 0.2, 0.9, 0.15) * 0.6, 0.55); place(y, engine(0.45, 40, 190, 6, 0.3) * adsr(0.45, 0.02, 0.2, 0.9, 0.15) * 0.6, 0.95)
place(y, S["bov"] * 0.6, 1.35); place(y, synth(69, 0.5) * 0.35, 1.05); place(y, synth(76, 0.5) * 0.3, 1.05); place(y, thud(130, 45, 0.3) * 0.7, 1.05); S["start"] = verb(y, 0.5, 0.2)

# a diamond: a glassy two-note chime with a shimmer on top
y = blank(0.7); place(y, bell(mtof(88), 0.6, 1.4) * 0.5, 0); place(y, bell(mtof(95), 0.55, 1.4) * 0.45, 0.05)
place(y, filt(noise(0.4), "hp", 7000) * env(0.4, 0.002, 0.12) * 0.12, 0); place(y, osc(np.full(n_(0.5), mtof(100)), "sine") * env(0.5, 0.004, 0.16) * 0.12, 0.08)
S["gem"] = wide(y, 0.7, 0.25)
# a barrel roll: a wind whoosh sweeping across the stereo field, a rising synth and a sparkle
t = tt(1.0); wind = filt(noise(1.0), "bp", (400, 3200)) * np.sin(np.pi * t / 1.0) ** 2
rise = osc(320 + 900 * (t / 1.0) ** 2, "saw") * env(1.0, 0.2, 0.3) * 0.08
y = wind + filt(rise, "lp", 3000); pan = 0.5 + 0.5 * np.sin(np.pi * 2 * t / 1.0)
st = np.stack([y * (1 - pan * 0.8), y * (0.2 + pan * 0.8)]); place2 = arp([84, 88, 91, 96], 0.06, 0.3, "bell", 0.2)
st[:, n_(0.62): n_(0.62) + place2.shape[-1]] += place2[: st.shape[-1] - n_(0.62)]
S["flip"] = st

src = open(os.path.join(HERE, "..", "src", "after", "sound.ts"), encoding="utf-8").read()
arr = src[src.index("export const AG_SFX = ["): src.index("] as const;")]
names = re.findall(r'"([a-z0-9_]+)"', arr)
missing = [n for n in names if n not in S]
assert not missing, missing
gear = open(os.path.join(HERE, "..", "src", "after", "gear.ts"), encoding="utf-8").read()
gun_sfx = re.findall(r'sfx: "([a-z0-9_]+)"', gear)
assert gun_sfx and all(g in names for g in gun_sfx), gun_sfx
for n in names: write(n, S[n])
print("done:", len(names), "sounds")
