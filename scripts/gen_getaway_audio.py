"""Getaway Gunner sound effects, synthesised from scratch (numpy + scipy; no samples, all original): the crew's guns
(the road rifle's crack, the twin SMGs' buzz, the heavy gun's thump and spin-up, the grenade launcher's pop, the long
rifle's boom, the tesla coil's zap, rockets, the minigun, the railgun's charge and shot, the flak cannon), dry clicks,
reloads and swaps; the gang's pistols and machine guns; bullets on metal, glass and bodies, critical hits, plates
ringing, tyres popping, panels and plates tearing off; three sizes of explosion, debris raining down, fireballs and
crackling fire; engines (bikes buzzing past, V8s, revs), horns, screeching tyres, crashes, helicopter rotors, drone
whine, a flamethrower; the gang yelling, laughing and screaming off their bikes, a boss's horn, warnings, incoming
shells and falling bombs; the truck taking hits, repairs, coins, crates, power weapons, the crew's abilities (nitro,
oil, an airstrike, dead-eye, an EMP, the wingman drone), freed hostages and broken locks; the flow of a run (go, stage
start, checkpoint, section start, run and world clear, wrecked) and menu sounds; and the worlds' ambience (wind, birds,
crows, gulls, waves, frogs, crickets, owls, a far siren, lava, clanking machines, chimes, drums, howls, insects, a hum).
The music is composed live in the game (src/getaway/music.ts).

usage: python scripts/gen_getaway_audio.py [out-dir]          (default: public/audio/arcade)
  Files: sfx_getaway_<name>.mp3 (mono). Needs ffmpeg on PATH or the imageio-ffmpeg package.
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
RNG = np.random.default_rng(20261202)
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


def env(d, a=0.005, dec=0.2, curve=1.0):
    t = tt(d)
    return np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a) / max(dec, 1e-4)) ** curve


def adsr(d, a, dcy, s, r):
    n = n_(d); t = np.arange(n) / SR
    e = np.where(t < a, t / max(a, 1e-4), s + (1 - s) * np.exp(-(t - a) / max(dcy, 1e-4)))
    rel = np.clip((d - t) / max(r, 1e-4), 0, 1)
    return e * rel


def sweep(f0, f1, d, kind="sine", curve="exp"):
    t = tt(d)
    f = f0 * (f1 / f0) ** (t / d) if curve == "exp" else f0 + (f1 - f0) * (t / d)
    ph = 2 * np.pi * np.cumsum(f) / SR
    if kind == "saw": return 2 * ((ph / (2 * np.pi)) % 1) - 1
    if kind == "square": return np.sign(np.sin(ph))
    if kind == "tri": return 2 * np.abs(2 * ((ph / (2 * np.pi)) % 1) - 1) - 1
    return np.sin(ph)


def tone(f, d, kind="sine"): return sweep(f, f, d, kind, "lin")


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


def pluck(m, d=0.4, bright=4000):
    f = mtof(m); t = tt(d)
    y = sum((0.6 ** k) * np.sin(2 * np.pi * f * (k + 1) * t) for k in range(6)) * np.exp(-t / (d * 0.3))
    return filt(y, "lp", bright)


def brass(m, d, bright=2500):
    f = mtof(m)
    y = sweep(f * 0.995, f, d, "saw", "lin") * 0.6 + sweep(f * 1.004, f * 1.004, d, "saw", "lin") * 0.4
    return filt(y, "lp", bright) * adsr(d, 0.03, 0.2, 0.7, 0.12)


def thud(f0=110, f1=40, d=0.3, g=1.0): return sweep(f0, f1, d) * env(d, 0.002, d * 0.35) * g


def place(y, x, at, g=1.0):
    o = int(at * SR)
    if o >= len(y): return y
    k = min(len(x), len(y) - o)
    y[o:o + k] += x[:k] * g
    return y


def blank(d): return np.zeros(n_(d))


def mx(*a):
    """add sounds of different lengths"""
    y = np.zeros(max(len(x) for x in a))
    for x in a: y[: len(x)] += x
    return y


def verb(y, size=0.6, wet=0.25):
    ir = noise(size) * np.exp(-tt(size) / (size * 0.28))
    ir = filt(ir, "lp", 6000)
    ir /= np.sqrt(np.sum(ir ** 2)) + 1e-9
    w = fftconvolve(y, ir)[: len(y) + n_(size)]
    dry = np.concatenate([y, np.zeros(len(w) - len(y))])
    return dry * (1 - wet) + w * wet


def crunch(d, lo, hi, dec, g=1.0, grains=0):
    y = filt(noise(d), "bp", (lo, hi)) * env(d, 0.001, dec) * g
    for _ in range(grains):
        place(y, filt(noise(0.02), "bp", (lo * 1.5, min(hi * 2, 15000))) * env(0.02, 0.0005, 0.006) * g * 0.6, RNG.random() * d * 0.7)
    return y


def zap(f0, f1, d, kind="square", lp=5000): return filt(sweep(f0, f1, d, kind), "lp", lp) * env(d, 0.001, d * 0.35)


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
    tmp = os.path.join(tempfile.gettempdir(), f"getaway_{name}.wav")
    with wave.open(tmp, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    dst = os.path.join(OUT, f"sfx_getaway_{name}.mp3")
    subprocess.run([ffmpeg(), "-y", "-hide_banner", "-loglevel", "error", "-i", tmp, "-codec:a", "libmp3lame", "-b:a", "96k", "-ac", "1", dst], check=True)
    os.remove(tmp)
    print("sfx", name, round(len(y) / SR, 2), "s", flush=True)



S = {}
# ---------------------------------------------------------------- the crew's guns
y = blank(0.34); place(y, crunch(0.1, 600, 9000, 0.028, 1.0), 0); place(y, thud(230, 65, 0.11), 0, 0.9); place(y, zap(2100, 650, 0.05), 0, 0.2)
S["rifle"] = verb(y, 0.35, 0.14)
y = blank(0.13); place(y, crunch(0.05, 1100, 9500, 0.013, 1.0), 0); place(y, thud(320, 120, 0.05), 0, 0.5); place(y, zap(2800, 1500, 0.025, "square", 6500), 0, 0.14)
S["smg"] = y
y = blank(0.22); place(y, crunch(0.08, 400, 7000, 0.02, 1.0), 0); place(y, thud(160, 50, 0.12), 0, 1.0); place(y, zap(1600, 500, 0.05), 0, 0.15)
S["hmg"] = verb(y, 0.3, 0.12)
y = blank(0.7); place(y, thud(220, 70, 0.12), 0, 0.9); place(y, filt(noise(0.08), "bp", (300, 2500)) * env(0.08, 0.002, 0.03), 0, 0.6); place(y, sweep(900, 300, 0.4, "tri") * env(0.4, 0.01, 0.15) * 0.15, 0.04)
S["launcher"] = verb(y, 0.5, 0.2)
y = blank(1.1); place(y, crunch(0.22, 300, 9500, 0.05, 1.0, 6), 0); place(y, thud(140, 38, 0.45), 0, 1.0); place(y, zap(3200, 400, 0.12), 0, 0.25)
S["marksman"] = verb(y, 1.0, 0.3)
d = 0.2; t = tt(d)
y = filt(noise(d), "bp", (1500, 9000)) * (np.abs(np.sin(2 * np.pi * 60 * t)) > 0.45) * env(d, 0.001, 0.08) * 0.7
place(y, zap(4200, 900, 0.12, "square", 8000) * 0.3, 0); place(y, np.sin(2 * np.pi * 110 * t) * env(d, 0.002, 0.06) * 0.25, 0)
S["tesla"] = y
d = 0.8; t = tt(d)
y = filt(noise(d), "bp", (300, 3200)) * np.minimum(1, t / 0.04) * np.exp(-t / 0.35) * 0.8
place(y, thud(90, 45, 0.3), 0, 0.8); place(y, sweep(500, 2400, 0.5, "saw") * env(0.5, 0.01, 0.2) * 0.08, 0.02)
S["rocket"] = y
y = blank(0.1); place(y, crunch(0.045, 500, 7000, 0.012, 1.0), 0); place(y, thud(170, 70, 0.06), 0, 0.8)
S["minigun"] = y
y = blank(1.2); d = 0.32; t = tt(d)
place(y, sweep(320, 3600, d, "sine") * np.minimum(1, t / 0.28) * 0.25, 0)
place(y, crunch(0.16, 1500, 12000, 0.05, 1.0), d); place(y, thud(220, 45, 0.35), d, 0.9); place(y, zap(5200, 500, 0.3, "saw", 9000) * 0.4, d)
S["rail"] = verb(y, 0.9, 0.3)
y = blank(0.7); place(y, crunch(0.4, 200, 6500, 0.1, 1.0, 10), 0); place(y, thud(110, 32, 0.4), 0, 1.0)
y2 = blank(0.7); place(y2, filt(noise(0.05), "bp", (1500, 5000)) * env(0.05, 0.001, 0.015), 0.34, 0.5); place(y2, thud(420, 300, 0.04), 0.39, 0.4)
S["flak"] = verb(y + y2, 0.5, 0.2)
d = 0.45; t = tt(d)
S["spin"] = filt(sweep(70, 440, d, "saw"), "bp", (200, 2600)) * (0.6 + 0.4 * np.sin(2 * np.pi * 42 * t)) * adsr(d, 0.05, 0.2, 0.7, 0.1) * 0.6
y = blank(0.12); place(y, filt(noise(0.012), "bp", (2000, 8000)) * env(0.012, 0.0005, 0.004), 0, 0.9); place(y, tone(900, 0.02, "square") * env(0.02, 0.001, 0.006) * 0.2, 0.005)
S["dry"] = y
y = blank(0.5)
for at, f in ((0, 1300), (0.2, 2100)): place(y, filt(noise(0.03), "bp", (f * 0.6, f * 2)) * env(0.03, 0.001, 0.01), at, 0.8); place(y, thud(f * 0.3, f * 0.2, 0.03), at, 0.3)
S["reload"] = y
y = blank(0.25); place(y, filt(noise(0.03), "bp", (1500, 5000)) * env(0.03, 0.001, 0.01), 0, 0.8); place(y, thud(700, 420, 0.04), 0.01, 0.4); place(y, tone(1900, 0.04) * env(0.04, 0.001, 0.015) * 0.3, 0.05)
S["reloadDone"] = y
y = blank(0.3); place(y, filt(noise(0.1), "bp", (600, 3000)) * env(0.1, 0.005, 0.04) * 0.6, 0); place(y, thud(500, 300, 0.04), 0.08, 0.5); place(y, filt(noise(0.03), "bp", (2000, 7000)) * env(0.03, 0.001, 0.01), 0.14, 0.5)
S["swap"] = y
# ---------------------------------------------------------------- the gang's guns
y = blank(0.25); place(y, crunch(0.06, 900, 8000, 0.018, 0.9), 0); place(y, thud(280, 110, 0.06), 0, 0.6)
S["pistol"] = verb(y, 0.4, 0.2)
y = blank(0.5)
for i in range(4): place(y, mx(crunch(0.05, 600, 7000, 0.014, 0.9), thud(200, 80, 0.05) * 0.7), i * 0.075)
S["enemyMg"] = verb(y, 0.4, 0.18)
d = 0.3; t = tt(d)
S["throw"] = filt(noise(d), "bp", (500, 3000)) * np.sin(np.pi * t / d) ** 2 * 0.7
# ---------------------------------------------------------------- hits
y = blank(0.25)
for f in (900, 1460, 2310): place(y, np.sin(2 * np.pi * f * tt(0.2)) * np.exp(-tt(0.2) / 0.05) * 0.25, 0)
place(y, crunch(0.05, 1500, 9000, 0.012, 0.7), 0)
S["hitMetal"] = y
y = blank(0.5); place(y, crunch(0.08, 3000, 12000, 0.025, 0.9), 0)
for i in range(7): place(y, bell(3200 + RNG.random() * 4500, 0.14, 2.5) * 0.16, RNG.random() * 0.18)
S["hitGlass"] = verb(y, 0.4, 0.2)
y = blank(0.2); place(y, thud(180, 80, 0.08), 0, 0.9); place(y, crunch(0.05, 300, 2500, 0.015, 0.5), 0)
S["hitBody"] = y
y = blank(0.4); place(y, crunch(0.05, 2000, 11000, 0.012, 0.9), 0); place(y, bell(2700, 0.25, 1.8) * 0.4, 0); place(y, bell(4000, 0.18, 1.8) * 0.25, 0.02); place(y, thud(350, 160, 0.06), 0, 0.5)
S["crit"] = verb(y, 0.4, 0.2)
y = blank(0.5); place(y, bell(2400 + RNG.random() * 600, 0.35, 1.2) * 0.5, 0); place(y, sweep(3200, 1800, 0.25, "sine") * env(0.25, 0.002, 0.08) * 0.3, 0.01); place(y, crunch(0.03, 3000, 9000, 0.008, 0.5), 0)
S["ping"] = verb(y, 0.5, 0.25)
y = blank(0.7); place(y, filt(noise(0.06), "lp", 2500) * env(0.06, 0.0005, 0.02) * 1.2, 0); place(y, thud(200, 50, 0.2), 0, 1.0); place(y, filt(noise(0.5), "bp", (300, 3000)) * env(0.5, 0.01, 0.2) * 0.5, 0.03)
S["tirePop"] = verb(y, 0.5, 0.2)
y = blank(0.8)
for f in (380, 640, 1050, 1750): place(y, np.sin(2 * np.pi * f * tt(0.6)) * np.exp(-tt(0.6) / 0.15) * 0.25, 0)
place(y, crunch(0.2, 800, 7000, 0.05, 0.8, 6), 0); place(y, thud(160, 60, 0.2), 0, 0.6)
for i in range(3): place(y, mx(bell(1200 + RNG.random() * 900, 0.15, 1.5) * 0.2, crunch(0.04, 1500, 6000, 0.01, 0.4)), 0.25 + i * 0.12 + RNG.random() * 0.05)
S["panelOff"] = verb(y, 0.6, 0.25)
y = blank(1.0)
for f in (520, 780, 1240, 1980): place(y, np.sin(2 * np.pi * f * tt(0.9)) * np.exp(-tt(0.9) / 0.3) * 0.28, 0)
place(y, crunch(0.1, 1500, 9000, 0.03, 0.7), 0)
S["plateOff"] = verb(y, 0.8, 0.3)
# ---------------------------------------------------------------- blasts
d = 1.5; t = tt(d)
y = filt(noise(d), "lp", 900) * np.exp(-t / 0.5) * 1.6
place(y, thud(80, 26, 0.9), 0, 1.4); place(y, crunch(0.5, 300, 7000, 0.15, 0.7, 14), 0.02)
S["boom"] = verb(y, 1.0, 0.25)
d = 2.5; t = tt(d)
y = filt(noise(d), "lp", 700) * np.exp(-t / 0.9) * 1.8
place(y, thud(70, 22, 1.4), 0, 1.6); place(y, crunch(0.8, 200, 6000, 0.25, 0.8, 22), 0.02); place(y, thud(50, 25, 1.0), 0.15, 0.8)
for i in range(6): place(y, mx(bell(700 + RNG.random() * 1500, 0.3, 1.5) * 0.12, crunch(0.08, 1200, 6000, 0.02, 0.3)), 0.5 + RNG.random() * 1.2)
S["boomBig"] = verb(y, 1.4, 0.3)
d = 3.4; t = tt(d)
y = filt(noise(d), "lp", 600) * np.exp(-t / 1.2) * 2.0
place(y, thud(60, 18, 2.0), 0, 1.8); place(y, crunch(1.2, 150, 5000, 0.35, 0.9, 30), 0.02); place(y, thud(45, 20, 1.4), 0.25, 1.0); place(y, filt(noise(1.5), "lp", 300) * env(1.5, 0.2, 0.8) * 0.8, 0.3)
for i in range(10): place(y, mx(bell(600 + RNG.random() * 1800, 0.35, 1.4) * 0.1, crunch(0.1, 800, 5000, 0.03, 0.3)), 0.6 + RNG.random() * 2.0)
S["boomHuge"] = verb(y, 1.8, 0.35)
y = blank(1.4)
for i in range(16): place(y, mx(bell(900 + RNG.random() * 2600, 0.18, 1.6) * 0.2, crunch(0.06, 1500, 7000, 0.015, 0.35), thud(220 + RNG.random() * 200, 90, 0.05) * 0.3), RNG.random() * 1.1)
S["debris"] = verb(y, 0.7, 0.25)
d = 0.9; t = tt(d)
S["whoosh"] = filt(noise(d), "bp", (300, 4000)) * np.sin(np.pi * t / d) ** 2 * 0.8
y = blank(1.6)
for i in range(30): place(y, filt(noise(0.015), "bp", (1500, 7000)) * env(0.015, 0.0005, 0.004) * (0.3 + RNG.random() * 0.5), RNG.random() * 1.5)
place(y, filt(noise(1.6), "lp", 400) * 0.3, 0)
S["crackle"] = y
# ---------------------------------------------------------------- engines, tyres and crashes
def engine(f0, f1, d, harm=(1, 2, 3, 4), rough=0.3, lp=2200):
    t = tt(d); f = f0 * (f1 / f0) ** (t / d)
    ph = 2 * np.pi * np.cumsum(f) / SR
    y = sum(np.sign(np.sin(ph * h)) * (0.6 ** i) for i, h in enumerate(harm))
    y = y * (1 + rough * np.sin(2 * np.pi * f * 0.5 * t))
    return filt(y, "lp", lp)
d = 1.1; t = tt(d)
y = engine(95, 150, d, (1, 2, 3), 0.25, 3400) * np.sin(np.pi * t / d) ** 1.4 * 0.45
y += filt(noise(d), "bp", (800, 4000)) * np.sin(np.pi * t / d) ** 2 * 0.12
S["bike"] = y
d = 1.3; t = tt(d)
S["car"] = engine(48, 70, d, (1, 2, 3, 4), 0.45, 1500) * np.sin(np.pi * t / d) ** 1.2 * 0.6 + filt(noise(d), "lp", 600) * np.sin(np.pi * t / d) * 0.15
d = 0.9; t = tt(d)
S["rev"] = engine(55, 130, d, (1, 2, 3), 0.4, 2000) * adsr(d, 0.05, 0.3, 0.8, 0.25) * 0.7
y = blank(1.0)
for m, at in ((60, 0), (64, 0)): place(y, filt(sweep(mtof(m), mtof(m), 0.7, "square"), "lp", 2200) * adsr(0.7, 0.02, 0.2, 0.8, 0.1) * 0.35, at)
S["horn"] = verb(y, 0.7, 0.3)
d = 0.9; t = tt(d)
S["skid"] = filt(noise(d), "bp", (1200, 3400)) * (0.7 + 0.3 * np.sin(2 * np.pi * 23 * t)) * adsr(d, 0.03, 0.4, 0.6, 0.3) * 0.7 + np.sin(2 * np.pi * (1700 + 120 * np.sin(2 * np.pi * 9 * t)) * t) * adsr(d, 0.03, 0.4, 0.5, 0.3) * 0.12
y = blank(1.2); place(y, thud(110, 35, 0.4), 0, 1.2); place(y, crunch(0.6, 300, 7000, 0.15, 1.0, 18), 0)
for f in (330, 560, 870, 1400): place(y, np.sin(2 * np.pi * f * tt(0.8)) * np.exp(-tt(0.8) / 0.2) * 0.2, 0.02)
for i in range(6): place(y, mx(bell(1000 + RNG.random() * 2000, 0.2, 1.5) * 0.15, crunch(0.06, 1500, 6000, 0.015, 0.3)), 0.2 + RNG.random() * 0.8)
S["crash"] = verb(y, 0.8, 0.25)
d = 1.4; t = tt(d)
S["rotor"] = filt(noise(d), "lp", 700) * (0.4 + 0.6 * (np.sin(2 * np.pi * 14 * t) > 0.3)) * np.sin(np.pi * t / d) * 0.8 + engine(60, 64, d, (1, 2), 0.2, 600) * np.sin(np.pi * t / d) * 0.2
d = 1.0; t = tt(d)
S["drone"] = (np.sin(2 * np.pi * 420 * t) * 0.3 + np.sin(2 * np.pi * 840 * t) * 0.15 + filt(noise(d), "bp", (500, 3000)) * 0.15) * (0.8 + 0.2 * np.sin(2 * np.pi * 9 * t)) * np.sin(np.pi * t / d)
d = 0.9; t = tt(d)
S["flame"] = filt(noise(d), "bp", (150, 2400)) * (0.7 + 0.3 * np.sin(2 * np.pi * 27 * t)) * adsr(d, 0.04, 0.3, 0.8, 0.25) * 0.95
# ---------------------------------------------------------------- the gang
d = 0.5; t = tt(d)
S["yell"] = verb(filt(sweep(240, 330, d, "saw") * (1 + 0.3 * np.sin(2 * np.pi * 6 * t)), "bp", (300, 2400)) * adsr(d, 0.03, 0.2, 0.6, 0.15) * 0.6, 0.5, 0.25)
y = blank(0.9)
for i in range(5): place(y, filt(sweep(300, 230, 0.12, "saw"), "bp", (300, 2200)) * env(0.12, 0.01, 0.05) * 0.5, i * 0.14)
S["laugh"] = verb(y, 0.6, 0.3)
d = 0.8; t = tt(d)
S["scream"] = verb(filt(sweep(620, 280, d, "saw") * (1 + 0.25 * np.sin(2 * np.pi * 11 * t)), "bp", (400, 3000)) * adsr(d, 0.02, 0.3, 0.6, 0.2) * 0.5, 0.6, 0.3)
y = blank(2.0)
for m in (48, 52, 55): place(y, filt(sweep(mtof(m), mtof(m), 1.6, "saw"), "lp", 1400) * adsr(1.6, 0.05, 0.5, 0.8, 0.4) * 0.3, 0)
place(y, thud(70, 30, 0.6), 0, 0.6)
S["bossHorn"] = verb(y, 1.2, 0.35)
y = blank(0.7)
for i in range(3): place(y, tone(980, 0.1, "square") * env(0.1, 0.003, 0.05) * 0.4, i * 0.18)
S["warn"] = filt(y, "lp", 4000)
d = 1.2; t = tt(d)
S["incoming"] = sweep(2400, 600, d, "sine") * adsr(d, 0.05, 0.6, 0.7, 0.2) * 0.4 + filt(noise(d), "bp", (1000, 5000)) * t / d * 0.2
d = 1.0; t = tt(d)
S["bombFall"] = sweep(1800, 500, d, "sine") * adsr(d, 0.05, 0.5, 0.8, 0.1) * 0.35
# ---------------------------------------------------------------- the truck and the crew
y = blank(0.35); place(y, mx(crunch(0.08, 500, 6000, 0.02, 0.8), thud(160, 60, 0.1)), 0); place(y, bell(900, 0.2, 1.2) * 0.2, 0.01)
S["hurt"] = y
y = blank(0.8); place(y, thud(90, 30, 0.4), 0, 1.2); place(y, crunch(0.4, 200, 6000, 0.1, 1.0, 12), 0)
for f in (300, 520, 850): place(y, np.sin(2 * np.pi * f * tt(0.6)) * np.exp(-tt(0.6) / 0.15) * 0.25, 0.02)
S["hurtBig"] = verb(y, 0.6, 0.25)
y = blank(0.3); place(y, bell(1500, 0.25, 1.4) * 0.5, 0); place(y, crunch(0.04, 2000, 8000, 0.01, 0.4), 0)
S["shieldHit"] = verb(y, 0.4, 0.25)
y = blank(1.0)
for i in range(4): place(y, mx(crunch(0.06, 1500, 6000, 0.02, 0.5), thud(600, 400, 0.04) * 0.4), i * 0.12)
for i, m in enumerate((72, 76, 79, 84)): place(y, pluck(m, 0.4, 5000), 0.5 + i * 0.06, 0.4)
S["repair"] = verb(y, 0.6, 0.25)
y = blank(0.4)
for i, m in enumerate((88, 95)): place(y, bell(mtof(m), 0.3, 1.6), i * 0.06, 0.4)
S["coin"] = y
y = blank(0.5); place(y, mx(crunch(0.1, 300, 3000, 0.03, 0.7, 6), thud(180, 80, 0.1)), 0); place(y, bell(mtof(84), 0.3, 1.4) * 0.3, 0.1)
S["crate"] = y
y = blank(1.0)
for i, m in enumerate((67, 71, 74, 79, 83, 86)): place(y, zap(mtof(m), mtof(m), 0.12, "square", 4500) * 0.3, i * 0.06)
place(y, sweep(300, 1400, 0.6, "saw") * env(0.6, 0.02, 0.2) * 0.12, 0)
S["power"] = verb(y, 0.6, 0.25)
d = 1.6; t = tt(d)
y = engine(60, 240, d, (1, 2, 3), 0.3, 3000) * adsr(d, 0.05, 0.6, 0.7, 0.3) * 0.5 + filt(noise(d), "bp", (400, 5000)) * np.minimum(1, t / 0.2) * np.exp(-t / 1.0) * 0.5
place(y, thud(120, 50, 0.3), 0, 0.6)
S["nitro"] = verb(y, 0.6, 0.2)
y = blank(1.0); place(y, filt(noise(0.8), "lp", 900) * env(0.8, 0.05, 0.3) * 0.7, 0)
for i in range(6): place(y, sweep(300 + RNG.random() * 200, 150, 0.12) * env(0.12, 0.005, 0.05) * 0.3, 0.1 + i * 0.12)
S["oil"] = verb(y, 0.6, 0.3)
y = blank(2.2)
place(y, engine(80, 110, 1.4, (1, 2, 3), 0.2, 2500) * np.sin(np.pi * tt(1.4) / 1.4) * 0.4, 0)
for i in range(4): place(y, sweep(2000, 600, 0.5) * env(0.5, 0.02, 0.2) * 0.25, 0.5 + i * 0.2)
S["airstrike"] = verb(y, 1.0, 0.3)
y = blank(1.2); d = 1.0; t = tt(d)
place(y, sweep(800, 120, d, "sine") * env(d, 0.01, 0.4) * 0.5, 0); place(y, bell(mtof(91), 0.8, 1.2) * 0.3, 0)
S["focus"] = verb(y, 1.2, 0.45)
y = blank(1.4); d = 0.8; t = tt(d)
place(y, filt(noise(d), "bp", (1500, 9000)) * (np.abs(np.sin(2 * np.pi * 50 * t)) > 0.5) * env(d, 0.002, 0.3) * 0.6, 0)
place(y, sweep(2000, 80, 1.2, "sine") * env(1.2, 0.005, 0.5) * 0.5, 0); place(y, thud(150, 40, 0.5), 0, 0.6)
S["emp"] = verb(y, 1.0, 0.35)
y = blank(1.0); place(y, S["drone"][: n_(0.8)] * 0.7, 0)
for i, m in enumerate((79, 86)): place(y, zap(mtof(m), mtof(m), 0.1, "square", 4500) * 0.3, 0.1 + i * 0.1)
S["droneUp"] = verb(y, 0.6, 0.25)
y = blank(1.4)
for i in range(4): place(y, filt(sweep(380 + i * 30, 500 + i * 30, 0.25, "saw"), "bp", (300, 2500)) * env(0.25, 0.02, 0.1) * 0.3, i * 0.08)
for i, m in enumerate((72, 76, 79, 84)): place(y, pluck(m, 0.5, 5000), 0.4 + i * 0.08, 0.4)
S["freed"] = verb(y, 0.8, 0.3)
y = blank(0.5); place(y, mx(crunch(0.06, 1500, 8000, 0.02, 0.8), thud(500, 260, 0.05) * 0.6), 0)
for f in (1400, 2200): place(y, np.sin(2 * np.pi * f * tt(0.3)) * np.exp(-tt(0.3) / 0.08) * 0.3, 0.02)
S["lockBreak"] = verb(y, 0.5, 0.25)
# ---------------------------------------------------------------- the flow
y = blank(1.2)
for i, m in enumerate((69, 76)): place(y, brass(m, 0.22, 3200), i * 0.15, 0.5)
place(y, brass(81, 0.7, 3600) + brass(85, 0.7, 3600) * 0.6, 0.32, 0.45)
S["go"] = verb(y, 0.8, 0.3)
y = blank(2.2)
place(y, engine(60, 180, 1.0, (1, 2, 3), 0.3, 2500) * adsr(1.0, 0.05, 0.4, 0.7, 0.2) * 0.35, 0)
for i, m in enumerate((57, 64, 69, 73, 76)): place(y, pluck(m, 0.6, 4000), 0.5 + i * 0.09, 0.5)
place(y, brass(69, 1.0, 2500) + brass(76, 1.0, 2500) * 0.6, 1.0, 0.35)
S["stageStart"] = verb(y, 1.0, 0.35)
y = blank(2.0)
for i, m in enumerate((72, 76, 79, 84)): place(y, brass(m, 0.25, 3400), i * 0.09, 0.45)
place(y, brass(84, 0.9, 3600) + brass(88, 0.9, 3600) * 0.7, 0.4, 0.4)
for i in range(8): place(y, bell(mtof(91 + RNG.integers(0, 12)), 0.4, 2.0), 0.4 + RNG.random() * 0.8, 0.12)
S["checkpoint"] = verb(y, 1.1, 0.35)
y = blank(1.0)
for i, m in enumerate((64, 71, 76)): place(y, brass(m, 0.25, 3000), i * 0.12, 0.45)
S["sectionStart"] = verb(y, 0.7, 0.3)
y = blank(2.8)
for i, m in enumerate((72, 76, 79, 84, 88)): place(y, brass(m, 0.3, 3200), i * 0.11, 0.42)
place(y, brass(84, 1.5, 3600) + brass(88, 1.5, 3600) * 0.8 + brass(91, 1.5, 3600) * 0.6, 0.6, 0.4)
for i in range(16): place(y, bell(mtof(91 + RNG.integers(0, 16)), 0.4, 2.0), 0.6 + RNG.random() * 1.6, 0.12)
S["clear"] = verb(y, 1.3, 0.35)
y = blank(3.6)
for i, m in enumerate((60, 64, 67, 72, 76, 79, 84)): place(y, brass(m, 0.35, 3200), i * 0.12, 0.4)
place(y, brass(72, 2.1, 3800) + brass(76, 2.1, 3800) * 0.8 + brass(79, 2.1, 3800) * 0.7 + brass(84, 2.1, 3800) * 0.6, 0.9, 0.4)
for i in range(24): place(y, bell(mtof(88 + RNG.integers(0, 20)), 0.5, 2.0), 0.9 + RNG.random() * 2.2, 0.1)
S["worldClear"] = verb(y, 1.5, 0.4)
y = blank(2.4); place(y, thud(80, 25, 1.0), 0, 1.2); place(y, crunch(0.8, 200, 5000, 0.2, 0.9, 16), 0)
for i, m in enumerate((64, 62, 59, 55)): place(y, brass(m, 0.4, 2000), 0.6 + i * 0.22, 0.4)
S["wrecked"] = verb(y, 1.2, 0.35)
y = blank(0.08); place(y, tone(1200, 0.04, "square") * env(0.04, 0.001, 0.012) * 0.3, 0); place(y, thud(500, 300, 0.03), 0, 0.3)
S["tap"] = filt(y, "lp", 5000)
y = blank(0.3); place(y, sweep(500, 1100, 0.12, "tri") * env(0.12, 0.003, 0.05) * 0.5, 0); place(y, sweep(700, 1500, 0.12, "tri") * env(0.12, 0.003, 0.05) * 0.4, 0.07)
S["open"] = y
y = blank(0.7)
for i, m in enumerate((84, 88, 91, 96)): place(y, bell(mtof(m), 0.4, 1.4), i * 0.06, 0.32)
place(y, crunch(0.06, 2000, 9000, 0.02, 0.3), 0)
S["buy"] = verb(y, 0.6, 0.25)
y = blank(0.9)
for i, m in enumerate((67, 71, 74, 79, 83, 86)): place(y, zap(mtof(m), mtof(m), 0.12, "square", 4500) * 0.3, i * 0.06)
place(y, mx(crunch(0.08, 800, 5000, 0.02, 0.4), thud(300, 180, 0.06) * 0.4), 0)
S["upgrade"] = verb(y, 0.6, 0.25)
y = blank(0.5)
for i, m in enumerate((84, 88, 91)): place(y, zap(mtof(m), mtof(m), 0.08, "square", 5000) * 0.28, i * 0.05)
S["combo"] = verb(y, 0.4, 0.2)


# ---------------------------------------------------------------- ambience (played quietly, left or right)
def chirp_seq(fs, d=0.08, gap=0.05, g=0.5):
    y = blank(len(fs) * (d + gap) + 0.2)
    for i, (f0, f1) in enumerate(fs): place(y, sweep(f0, f1, d) * env(d, 0.005, d * 0.4) * g, i * (d + gap))
    return y


d = 2.2; t = tt(d)
S["wind"] = filt(noise(d), "bp", (200, 1200)) * np.sin(np.pi * t / d) ** 2 * 0.6
S["birdA"] = verb(chirp_seq([(3400, 5100), (3100, 4800), (3800, 5300), (3300, 4600)], 0.06, 0.035), 0.5, 0.2)
d = 0.9; t = tt(d)
S["birdB"] = verb(np.sin(2 * np.pi * (2700 + 700 * np.sin(2 * np.pi * 18 * t)) * t) * adsr(d, 0.05, 0.3, 0.5, 0.2) * 0.4, 0.5, 0.25)
y = blank(0.9)
for at in (0, 0.34): place(y, filt(sweep(720, 530, 0.22, "saw") + filt(noise(0.22), "bp", (800, 2200)) * 0.6, "bp", (500, 2500)) * env(0.22, 0.01, 0.1) * 0.5, at)
S["crow"] = verb(y, 0.8, 0.35)
y = blank(0.9)
place(y, filt(sweep(1500, 850, 0.2, "saw"), "bp", (700, 2600)) * env(0.2, 0.01, 0.08) * 0.5, 0)
place(y, filt(sweep(1300, 650, 0.3, "saw"), "bp", (600, 2400)) * env(0.3, 0.01, 0.12) * 0.5, 0.24)
S["gull"] = verb(y, 0.8, 0.35)
d = 2.4; t = tt(d)
S["waves"] = filt(noise(d), "lp", 900) * (np.sin(np.pi * t / d) ** 1.5) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.4 * t)) * 0.7
y = blank(0.9)
for i in range(3): place(y, filt(np.sign(np.sin(2 * np.pi * 92 * tt(0.16))), "bp", (150, 900)) * env(0.16, 0.01, 0.06), i * 0.22, 0.5)
S["frog"] = verb(y, 0.6, 0.3)
y = blank(1.4)
for i in range(6): place(y, tone(4400, 0.05) * (np.sin(2 * np.pi * 62 * tt(0.05)) > 0) * env(0.05, 0.003, 0.02) * 0.35, i * 0.2 + (i % 2) * 0.05)
S["crickets"] = y
y = blank(1.3)
for i, at in enumerate((0, 0.45)): place(y, filt(tone(360 - i * 25, 0.34, "tri"), "lp", 900) * adsr(0.34, 0.05, 0.15, 0.6, 0.12), at, 0.5)
S["owl"] = verb(y, 1.0, 0.45)
d = 2.0; t = tt(d)
S["siren"] = verb(np.sin(2 * np.pi * (700 + 250 * np.sin(2 * np.pi * 1.2 * t)) * t) * np.sin(np.pi * t / d) * 0.3, 1.2, 0.5)
y = blank(1.6)
for i in range(6): place(y, thud(90 + RNG.random() * 60, 40, 0.15) * 0.5 + filt(noise(0.15), "lp", 500) * env(0.15, 0.01, 0.05) * 0.4, i * 0.22 + RNG.random() * 0.1)
S["lava"] = verb(y, 0.8, 0.3)
y = blank(1.4)
for i in range(5): place(y, mx(bell(420 + (i % 3) * 180, 0.14, 2.2) * 0.35, crunch(0.12, 1200, 5000, 0.01, 0.25)), i * 0.24)
S["clank"] = verb(y, 0.8, 0.35)
y = blank(1.6)
for i, m in enumerate((93, 97, 100, 105, 102)): place(y, bell(mtof(m), 1.0, 1.0), i * 0.18, 0.25)
S["chimes"] = verb(y, 1.0, 0.45)
y = blank(1.6)
for i, at in enumerate((0, 0.3, 0.45, 0.75, 1.05, 1.2)): place(y, mx(thud(120 if i % 3 else 80, 45, 0.2) * (1 if i % 3 else 1.3), filt(noise(0.05), "bp", (200, 1200)) * env(0.05, 0.001, 0.02) * 0.3), at, 0.6)
S["drums"] = verb(y, 1.0, 0.35)
d = 1.8; t = tt(d)
S["howl"] = verb(filt(sweep(380, 620, d, "saw") * (1 + 0.2 * np.sin(2 * np.pi * 5 * t)), "bp", (300, 1800)) * adsr(d, 0.3, 0.6, 0.6, 0.5) * 0.4, 1.4, 0.5)
d = 1.6; t = tt(d)
S["insects"] = filt(noise(d), "bp", (5000, 9000)) * (0.5 + 0.5 * np.sin(2 * np.pi * 34 * t)) * np.sin(np.pi * t / d) * 0.35
d = 2.0; t = tt(d)
S["hum"] = (np.sin(2 * np.pi * 110 * t) * 0.3 + np.sin(2 * np.pi * 220 * t) * 0.15 + np.sin(2 * np.pi * 330 * t) * 0.08) * np.sin(np.pi * t / d) * (0.8 + 0.2 * np.sin(2 * np.pi * 3 * t))


# ---------------------------------------------------------------- the Armory and the power weapons (added later: kept
# after everything else so the sounds above come out the same)
y = blank(0.75); place(y, crunch(0.14, 250, 8000, 0.04, 1.0, 8), 0); place(y, thud(140, 38, 0.24), 0, 1.0)
for at, f in ((0.36, 1100), (0.48, 1700)): place(y, filt(noise(0.03), "bp", (f * 0.6, f * 2)) * env(0.03, 0.001, 0.01), at, 0.5); place(y, thud(f * 0.3, f * 0.2, 0.03), at, 0.25)
S["scatter"] = verb(y, 0.6, 0.22)
y = blank(0.9); place(y, crunch(0.13, 350, 10000, 0.035, 1.0, 4), 0); place(y, thud(150, 34, 0.34), 0, 1.1); place(y, zap(2600, 500, 0.08), 0, 0.2)
S["cannon"] = verb(y, 0.8, 0.28)
y = blank(0.22); place(y, crunch(0.07, 800, 10500, 0.018, 1.0), 0); place(y, thud(260, 90, 0.07), 0, 0.7); place(y, zap(2600, 900, 0.04), 0, 0.18)
S["carbine"] = verb(y, 0.3, 0.12)
y = blank(0.4); place(y, crunch(0.1, 280, 8000, 0.03, 1.0, 5), 0); place(y, thud(130, 45, 0.15), 0, 1.0)
S["autoshot"] = verb(y, 0.45, 0.18)
d = 0.3; t = tt(d)
y = filt(sweep(1900, 260, d, "square"), "lp", 4200) * env(d, 0.001, 0.08) * 0.45
place(y, sweep(950, 180, 0.2) * env(0.2, 0.001, 0.07) * 0.5, 0); place(y, filt(noise(0.05), "bp", (1500, 7000)) * env(0.05, 0.001, 0.015) * 0.4, 0)
S["repeater"] = verb(y, 0.35, 0.18)
y = blank(1.0); place(y, filt(sweep(2600, 700, 0.35, "saw"), "lp", 7000) * env(0.35, 0.002, 0.12) * 0.35, 0); place(y, bell(1800, 0.5, 1.4) * 0.3, 0)
place(y, crunch(0.08, 2500, 12000, 0.02, 0.7), 0); place(y, thud(180, 50, 0.25), 0, 0.7)
S["lance"] = verb(y, 0.8, 0.3)
y = blank(0.1); place(y, crunch(0.045, 380, 6200, 0.012, 1.0), 0); place(y, thud(150, 58, 0.06), 0, 0.9)
S["rotary"] = y
d = 0.32; t = tt(d)
y = filt(noise(d), "bp", (180, 2600)) * np.sin(np.pi * t / d) * (0.7 + 0.3 * np.sin(2 * np.pi * 23 * t)) * 0.8
place(y, filt(noise(d), "lp", 260) * np.sin(np.pi * t / d) * 0.6, 0)
S["inferno"] = y
y = blank(1.2); place(y, crunch(0.16, 1000, 12000, 0.04, 1.0, 10), 0); place(y, thud(100, 30, 0.4), 0, 1.0); place(y, zap(6200, 700, 0.22, "saw", 9000) * 0.45, 0)
for i in range(8): place(y, filt(noise(0.012), "bp", (2000, 9000)) * env(0.012, 0.0005, 0.004) * 0.5, 0.05 + RNG.random() * 0.4)
S["thunder"] = verb(y, 1.0, 0.3)
y = blank(0.1); place(y, sweep(2300, 850, 0.07) * env(0.07, 0.001, 0.03) * 0.6, 0); place(y, filt(sweep(4600, 1700, 0.05, "square"), "lp", 7000) * env(0.05, 0.001, 0.02) * 0.15, 0)
S["laser"] = y
y = blank(1.1); place(y, thud(120, 55, 0.3), 0, 1.2); place(y, filt(noise(0.12), "lp", 700) * env(0.12, 0.002, 0.05), 0, 0.9)
place(y, sweep(1900, 1300, 0.45) * adsr(0.45, 0.08, 0.2, 0.6, 0.1) * 0.12, 0.25)
S["mortar"] = verb(y, 0.8, 0.28)
y = blank(0.08); place(y, crunch(0.035, 650, 8000, 0.01, 1.0), 0); place(y, thud(210, 90, 0.04), 0, 0.8)
S["gatling"] = y
d = 2.2; t = tt(d)
y = filt(noise(d), "bp", (90, 2200)) * np.minimum(1, t / 0.05) * np.exp(-t / 0.7) * 1.1
place(y, thud(60, 18, 1.0), 0, 1.5); place(y, filt(sweep(180, 900, 0.9, "saw"), "lp", 1800) * env(0.9, 0.05, 0.4) * 0.2, 0.05)
place(y, crunch(0.3, 200, 6000, 0.1, 0.8, 12), 0)
S["doom"] = verb(y, 1.6, 0.35)
y = blank(0.45)
for at, f in ((0, 1400), (0.12, 2200)): place(y, filt(noise(0.025), "bp", (f * 0.6, f * 2)) * env(0.025, 0.0005, 0.008), at, 0.8); place(y, thud(f * 0.35, f * 0.2, 0.03), at, 0.35)
place(y, bell(1900, 0.25, 1.6) * 0.25, 0.14)
S["equip"] = verb(y, 0.4, 0.2)
y = blank(0.9)
for i, m in enumerate((79, 84, 88, 91)): place(y, bell(mtof(m), 0.45, 1.3) * 0.32, i * 0.07)
place(y, sweep(900, 1800, 0.25) * env(0.25, 0.01, 0.1) * 0.18, 0)
S["heart"] = verb(y, 0.6, 0.3)

if __name__ == "__main__":
    only = set(filter(None, os.environ.get("GG_ONLY", "").split(",")))
    for k, y in S.items():
        if only and k not in only: continue
        write(k, y, peak=0.85 if k not in ("wind", "lava", "waves", "boomBig", "boomHuge", "bossHorn", "hum", "siren", "doom") else 0.74)
    print("done:", len(S), "sounds into", os.path.abspath(OUT))
