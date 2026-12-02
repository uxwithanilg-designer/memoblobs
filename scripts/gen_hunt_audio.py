"""Stickman Cube Hunter sound effects, synthesised from scratch (numpy + scipy; no samples, all original): the Pocket
Blaster, SMG, shotgun, rifle, minigun, sniper, RPG, laser, flamethrower, lightning coil and plasma cannon, reloads;
throws, explosions, frost bombs, the meteor strike, the sentry bot and fuses; jumps, the jetpack, landings, footsteps,
hurts, knock-outs and revives; monster hits, jelly squishes, the crunch and pop of a cube monster bursting, growls,
bats, hisses, crossbow bolts, fireballs, the boss's roar, slams and stomps, spawners, shattering, teleports, webs and
crab clacks; coins, coin bags, relics, lives, medkits, power-ups, chests, cages, villager cheers, the beacon, rune
gates, toppling towers, splashes and lava sizzles; zone and stage fanfares, the portal, a failed zone, the start, the
boss horn, warnings, streak stings and the menu sounds. The music is played live in the game (src/hunt/music.ts).

usage: python scripts/gen_hunt_audio.py [out-dir]          (default: public/audio/arcade)
  Files: sfx_hunt_<name>.mp3 (mono). Needs ffmpeg on PATH or the imageio-ffmpeg package.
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
RNG = np.random.default_rng(20261205)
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
    """air cut by a blade: a band of noise that sweeps up then away"""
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
    tmp = os.path.join(tempfile.gettempdir(), f"hunt_{name}.wav")
    with wave.open(tmp, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    dst = os.path.join(OUT, f"sfx_hunt_{name}.mp3")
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
    for i, m in enumerate(ms): place(y, (synth(m, d) if kind == "synth" else bell(mtof(m), d, 1.2)) * g, i * step)
    return y


S = {}
# ---------------------------------------------------------------- guns
def shot(top, low, d, crack=0.5, body=0.6, hp=150):
    y = blank(d + 0.05)
    place(y, burst(0.035, 1200, top, 0.0004, 0.01), 0, crack)
    place(y, thud(low * 2.2, low, d * 0.5) * body, 0)
    place(y, filt(noise(d), "lp", 2400) * env(d, 0.002, d * 0.25) * 0.4, 0.004)
    return filt(y, "hp", hp)
S["gun_pistol"] = verb(shot(9000, 110, 0.16, 0.7, 0.7), 0.25, 0.12)
S["gun_smg"] = shot(9500, 150, 0.08, 0.55, 0.45, 220)
y = shot(7000, 60, 0.42, 0.9, 1.1, 60); place(y, metal(900, 0.12) * 0.15, 0.22); place(y, burst(0.05, 800, 3000, 0.002, 0.02) * 0.4, 0.3); S["gun_shotgun"] = verb(y, 0.4, 0.16)
S["gun_rifle"] = verb(shot(11000, 120, 0.14, 0.8, 0.6), 0.3, 0.12)
S["gun_minigun"] = shot(8000, 160, 0.06, 0.5, 0.4, 260)
y = blank(0.9); place(y, burst(0.05, 1500, 12000, 0.0003, 0.012), 0, 1.0); place(y, thud(240, 50, 0.25) * 0.9, 0); place(y, filt(noise(0.8), "lp", 1100) * env(0.8, 0.01, 0.3) * 0.35, 0.02); place(y, metal(2400, 0.2) * 0.12, 0.3); S["gun_sniper"] = verb(y, 0.7, 0.28)
y = blank(0.8); place(y, filt(noise(0.7), "lp", 1300) * adsr(0.7, 0.04, 0.3, 0.5, 0.3), 0, 0.9); place(y, thud(110, 50, 0.25), 0, 0.9); place(y, sweep(260, 820, 0.6, "saw") * env(0.6, 0.02, 0.3) * 0.12, 0); S["gun_rocket"] = y
t = tt(0.3); y = (sweep(330, 340, 0.3, "saw", "lin") * 0.4 + sweep(661, 668, 0.3, "square", "lin") * 0.2) * (0.7 + 0.3 * np.sin(2 * np.pi * 36 * t)); y = filt(y, "lp", 4200) + filt(noise(0.3), "hp", 6000) * 0.12; S["gun_laser"] = y * adsr(0.3, 0.008, 0.1, 0.85, 0.08)
y = filt(noise(0.4), "bp", (250, 3200)) * adsr(0.4, 0.02, 0.15, 0.8, 0.15); place(y, filt(noise(0.4), "lp", 300) * env(0.4, 0.01, 0.2) * 0.6, 0); S["gun_flamer"] = y
y = blank(0.32); [place(y, burst(0.018, 2500, 11000, 0.0003, 0.005) * (0.5 + RNG.random() * 0.5), RNG.random() * 0.24) for _ in range(11)]; place(y, sweep(120, 110, 0.3, "square", "lin") * env(0.3, 0.004, 0.1) * 0.22, 0); S["gun_tesla"] = y
y = blank(0.5); place(y, sweep(180, 900, 0.18, "tri") * env(0.18, 0.005, 0.1) * 0.5, 0); place(y, sweep(900, 140, 0.35, "sine") * env(0.35, 0.003, 0.14) * 0.6, 0.12); place(y, burst(0.05, 600, 5000, 0.001, 0.02) * 0.4, 0.12); S["gun_plasma"] = verb(y, 0.45, 0.25)
y = blank(0.55); place(y, metal(1900, 0.1) * 0.35, 0); place(y, burst(0.03, 1500, 6000), 0.02, 0.4); place(y, metal(1500, 0.12) * 0.4, 0.3); place(y, burst(0.04, 1200, 5000), 0.31, 0.5); S["reload"] = y
y = blank(0.12); place(y, metal(2600, 0.06) * 0.5, 0); S["empty"] = y
# ---------------------------------------------------------------- bombs
S["throw"] = whoosh(0.28, 450, 1500, 0.8)
S["boom"] = explosion(1.0, 65, 2800)
S["boom_big"] = explosion(2.0, 45, 2100)
y = blank(1.2); place(y, sweep(2400, 600, 0.5, "tri") * env(0.5, 0.005, 0.2) * 0.3, 0); [place(y, bell(mtof(96 + k * 2), 0.6, 1.4) * 0.2, 0.05 + k * 0.05) for k in range(5)]; place(y, filt(noise(0.9), "hp", 3000) * env(0.9, 0.01, 0.35) * 0.4, 0); S["freeze"] = verb(y, 0.8, 0.35)
y = blank(2.4); place(y, sweep(2600, 300, 1.2, "sine") * adsr(1.2, 0.1, 0.4, 0.7, 0.2) * 0.25, 0); place(y, filt(noise(1.2), "bp", (800, 4000)) * adsr(1.2, 0.3, 0.4, 0.8, 0.2) * 0.4, 0); place(y, explosion(1.2, 55, 2400), 1.1); S["meteor"] = y
y = blank(0.8); place(y, metal(1300, 0.3) * 0.4, 0); place(y, sweep(400, 1600, 0.4, "square") * env(0.4, 0.01, 0.2) * 0.15, 0.2); place(y, arp([84, 91], 0.08, 0.15, "synth", 0.3), 0.5); S["turret"] = y
y = filt(noise(0.7), "hp", 2500) * (0.6 + 0.4 * np.sin(2 * np.pi * 26 * tt(0.7))) * adsr(0.7, 0.02, 0.2, 0.7, 0.1); S["fuse"] = y * 0.6
# ---------------------------------------------------------------- hero
y = blank(0.24); place(y, sweep(260, 620, 0.16, "square") * env(0.16, 0.003, 0.07) * 0.25, 0); place(y, whoosh(0.18, 700, 2000, 0.4), 0); S["jump"] = y
y = filt(noise(0.35), "bp", (400, 3200)) * adsr(0.35, 0.03, 0.12, 0.75, 0.12); place(y, thud(80, 60, 0.3) * 0.35, 0); S["jet"] = y
y = blank(0.25); place(y, thud(100, 40, 0.18), 0, 0.9); place(y, burst(0.1, 200, 1800, 0.002, 0.035) * 0.5, 0); S["land"] = y
y = blank(0.08); place(y, thud(170, 100, 0.05) * 0.6, 0); place(y, burst(0.03, 1200, 4500, 0.001, 0.008) * 0.35, 0); S["step"] = y
y = blank(0.4); place(y, thud(190, 60, 0.18), 0, 0.9); place(y, burst(0.06, 800, 4000, 0.001, 0.02), 0, 0.6); place(y, zap(600, 150, 0.28, "square") * 0.22, 0.02); S["hurt"] = y
S["down"] = verb(arp([72, 67, 63, 60, 55], 0.09, 0.3, "synth", 0.45), 0.5, 0.25)
y = blank(1.0); place(y, arp([60, 67, 72, 76, 79, 84], 0.05, 0.3, "bell", 0.35), 0); place(y, whoosh(0.6, 300, 3000, 0.5), 0); S["revive"] = verb(y, 0.6, 0.3)
# ---------------------------------------------------------------- monsters (blocky crunches and pops)
y = blank(0.12); place(y, burst(0.04, 1800, 7000, 0.0005, 0.012), 0, 0.6); place(y, thud(260, 140, 0.05) * 0.5, 0); S["hit"] = y
t = tt(0.4); f = 300 * np.exp(-t * 6) + 90; ph = 2 * np.pi * np.cumsum(f) / SR; y = np.sin(ph + 2.5 * np.sin(ph * 0.5)) * env(0.4, 0.004, 0.12); place(y, filt(noise(0.1), "lp", 1500) * env(0.1, 0.002, 0.03) * 0.4, 0); S["squish"] = y
y = blank(0.4)
for k in range(7): place(y, burst(0.03, 600 + RNG.random() * 1500, 3000 + RNG.random() * 4000, 0.0005, 0.012) * (0.5 + RNG.random() * 0.5), k * 0.022 + RNG.random() * 0.01)
place(y, thud(150, 60, 0.15) * 0.7, 0); S["crunch"] = y
y = blank(0.35); place(y, sweep(900, 220, 0.12, "square") * env(0.12, 0.002, 0.05) * 0.35, 0); place(y, arp([84, 91], 0.04, 0.1, "synth", 0.2), 0.03); place(y, burst(0.05, 1500, 6000, 0.0005, 0.015) * 0.5, 0); S["pop"] = y
t = tt(0.7); f = 95 * (1 + 0.2 * np.sin(2 * np.pi * 7 * t)); ph = 2 * np.pi * np.cumsum(f) / SR; y = np.tanh(np.sin(ph) * 3) * 0.5 + filt(noise(0.7), "bp", (150, 900)) * 0.4; S["growl"] = filt(y, "lp", 1800) * adsr(0.7, 0.05, 0.2, 0.8, 0.2)
y = blank(0.4); [place(y, sweep(2600, 1800, 0.05, "square", "lin") * env(0.05, 0.002, 0.03) * 0.3, k * 0.07) for k in range(4)]; place(y, whoosh(0.3, 900, 2600, 0.4), 0); S["bat"] = y
y = filt(noise(0.5), "hp", 3500) * adsr(0.5, 0.04, 0.2, 0.7, 0.15); S["hiss"] = y * 0.7
y = blank(0.25); place(y, metal(2200, 0.06) * 0.3, 0); place(y, whoosh(0.2, 1500, 3500, 0.5), 0.02); S["bolt"] = y
y = blank(0.5); place(y, filt(noise(0.45), "lp", 1800) * adsr(0.45, 0.02, 0.15, 0.6, 0.2) * 0.8, 0); place(y, sweep(300, 120, 0.35) * env(0.35, 0.01, 0.15) * 0.4, 0); S["fireball"] = y
t = tt(1.6); f = 110 * (1 + 0.12 * np.sin(2 * np.pi * 8 * t)) * np.linspace(1.25, 0.65, n_(1.6)); ph = 2 * np.pi * np.cumsum(f) / SR
y = np.tanh((2 * ((ph / (2 * np.pi)) % 1) - 1) * 3.4) * 0.6 + filt(noise(1.6), "bp", (150, 1300)) * 0.45; y = filt(y, "bp", (90, 2400)) * adsr(1.6, 0.12, 0.4, 0.85, 0.45); S["roar"] = verb(y, 0.9, 0.28)
y = blank(1.1); place(y, thud(70, 22, 0.85) * 1.3, 0); place(y, filt(noise(1.0), "lp", 550) * env(1.0, 0.005, 0.35), 0, 0.9); place(y, burst(0.2, 250, 2800, 0.001, 0.06) * 0.6, 0); S["slam"] = verb(y, 0.75, 0.22)
y = blank(0.4); place(y, thud(90, 40, 0.3), 0, 1.0); place(y, burst(0.1, 150, 1200, 0.002, 0.04) * 0.6, 0); S["stomp"] = y
y = blank(0.7); place(y, sweep(200, 1400, 0.4, "square") * env(0.4, 0.02, 0.2) * 0.2, 0); place(y, burst(0.2, 800, 5000, 0.005, 0.08) * 0.5, 0.05); place(y, thud(160, 60, 0.2) * 0.5, 0.05); S["spawn"] = verb(y, 0.4, 0.2)
y = blank(1.2); [place(y, metal(700 + RNG.random() * 1600, 0.5) * 0.2, RNG.random() * 0.2) for _ in range(5)]; place(y, explosion(0.9, 70, 3000), 0); [place(y, burst(0.04, 1500, 8000, 0.0005, 0.015) * 0.4, 0.1 + RNG.random() * 0.4) for _ in range(8)]; S["shatter"] = y
y = blank(0.6); place(y, sweep(2400, 300, 0.25, "sine") * env(0.25, 0.003, 0.1) * 0.4, 0); place(y, sweep(300, 2400, 0.25, "sine") * env(0.25, 0.003, 0.1) * 0.4, 0.22); place(y, filt(noise(0.5), "bp", (2000, 8000)) * env(0.5, 0.01, 0.15) * 0.2, 0); S["teleport"] = verb(y, 0.5, 0.3)
y = blank(0.35); place(y, filt(noise(0.3), "bp", (900, 3000)) * env(0.3, 0.005, 0.1) * 0.6, 0); place(y, sweep(800, 300, 0.25, "tri") * env(0.25, 0.005, 0.1) * 0.3, 0); S["web"] = y
y = blank(0.3); [place(y, burst(0.02, 2500, 7000, 0.0003, 0.006) * 0.6, k * 0.06) for k in range(4)]; S["clack"] = y
# ---------------------------------------------------------------- world
y = blank(0.3); place(y, sweep(mtof(88), mtof(88), 0.07, "square", "lin") * env(0.07, 0.002, 0.05) * 0.35, 0); place(y, sweep(mtof(95), mtof(95), 0.16, "square", "lin") * env(0.16, 0.002, 0.1) * 0.35, 0.06); S["coin"] = filt(y, "lp", 6000)
y = blank(0.6); [place(y, sweep(mtof(m), mtof(m), 0.09, "square", "lin") * env(0.09, 0.002, 0.07) * 0.3, i * 0.05) for i, m in enumerate([84, 88, 91, 96, 100])]; place(y, bell(mtof(100), 0.4, 1.3) * 0.25, 0.25); S["coin_big"] = verb(y, 0.4, 0.2)
y = blank(1.0); place(y, arp([79, 83, 86, 91, 95], 0.06, 0.4, "bell", 0.4), 0); place(y, sweep(800, 3200, 0.6, "tri") * env(0.6, 0.05, 0.3) * 0.12, 0); S["relic"] = verb(y, 0.7, 0.3)
S["life"] = verb(arp([72, 76, 79, 84, 88, 91], 0.07, 0.45, "bell", 0.45), 0.5, 0.25)
S["medkit"] = verb(arp([67, 74, 79, 86], 0.08, 0.35, "synth", 0.38), 0.4, 0.2)
y = arp([60, 64, 67, 72, 76, 79, 84], 0.04, 0.14); place(y, whoosh(0.3, 600, 3200, 0.35), 0); S["power"] = y
y = blank(1.2); place(y, metal(500, 0.3) * 0.4, 0); place(y, thud(120, 60, 0.2) * 0.6, 0); [place(y, sweep(mtof(m), mtof(m), 0.12, "square", "lin") * env(0.12, 0.002, 0.08) * 0.25, 0.2 + i * 0.06) for i, m in enumerate([79, 84, 88, 91, 96, 100, 103])]; S["chest"] = verb(y, 0.5, 0.25)
y = blank(0.7); [place(y, metal(900 + RNG.random() * 1100, 0.3) * 0.25, RNG.random() * 0.22) for _ in range(6)]; place(y, thud(150, 60, 0.2) * 0.7, 0); S["cage"] = y
y = blank(0.9); [place(y, sweep(mtof(m), mtof(m) * 1.02, 0.18, "tri", "lin") * adsr(0.18, 0.02, 0.05, 0.8, 0.05) * 0.35, i * 0.12) for i, m in enumerate([72, 76, 79, 84])]; place(y, filt(noise(0.6), "hp", 4000) * env(0.6, 0.05, 0.2) * 0.1, 0.1); S["cheer"] = y
t = tt(0.8); y = (sweep(440, 880, 0.8, "sine") * 0.4 + sweep(660, 1320, 0.8, "sine") * 0.25) * (0.6 + 0.4 * np.sin(2 * np.pi * 10 * t)) * adsr(0.8, 0.05, 0.3, 0.7, 0.2); S["beacon"] = verb(y, 0.5, 0.3)
y = blank(1.6); place(y, sweep(220, 1760, 1.0, "saw") * adsr(1.0, 0.6, 0.2, 0.9, 0.1) * 0.2, 0); place(y, arp([84, 88, 91, 96], 0.08, 0.5, "bell", 0.35), 0.9); S["beacon_done"] = verb(y, 0.8, 0.3)
y = blank(1.6); place(y, filt(noise(1.2), "lp", 500) * adsr(1.2, 0.05, 0.4, 0.8, 0.3) * 0.7, 0); place(y, thud(70, 35, 0.6) * 0.8, 0); [place(y, metal(300 + k * 90, 0.3) * 0.15, 0.2 + k * 0.25) for k in range(4)]; place(y, arp([72, 79, 84], 0.1, 0.4, "bell", 0.3), 0.9); S["gate"] = verb(y, 0.8, 0.28)
y = blank(2.2); place(y, sweep(1400, 200, 1.0, "saw") * env(1.0, 0.01, 0.4) * 0.15, 0); [place(y, burst(0.06, 300, 3000, 0.002, 0.03) * 0.4, 0.1 + RNG.random() * 0.8) for _ in range(10)]; place(y, explosion(1.2, 45, 2000), 0.9); S["tower"] = y
y = blank(0.6); place(y, filt(noise(0.5), "bp", (400, 4000)) * env(0.5, 0.005, 0.15) * 0.8, 0); place(y, thud(160, 60, 0.15) * 0.5, 0); [place(y, sweep(1200 + RNG.random() * 800, 600, 0.06) * env(0.06, 0.002, 0.03) * 0.15, 0.08 + RNG.random() * 0.3) for _ in range(6)]; S["splash"] = y
y = filt(noise(0.7), "hp", 2000) * adsr(0.7, 0.01, 0.25, 0.5, 0.2); place(y, thud(120, 60, 0.15) * 0.4, 0); S["sizzle"] = y * 0.8
# ---------------------------------------------------------------- flow and menus
y = blank(1.0); place(y, whoosh(0.4, 400, 2200, 0.5), 0); [place(y, sweep(mtof(m), mtof(m), 0.25, "square", "lin") * adsr(0.25, 0.01, 0.1, 0.6, 0.08) * 0.3, 0.3 + i * 0.09) for i, m in enumerate([67, 72, 76])]; place(y, thud(120, 50, 0.3) * 0.5, 0.3); S["zone"] = verb(y, 0.5, 0.2)
S["zone_clear"] = verb(arp([72, 76, 79, 84, 88], 0.07, 0.3), 0.5, 0.2)
y = blank(2.2); place(y, arp([60, 64, 67, 72, 76, 79, 84], 0.08, 0.3), 0); [place(y, brass(m, 1.0, 3200) * 0.38, 0.6) for m in (72, 76, 79, 84)]; place(y, thud(110, 45, 0.5) * 0.7, 0.6); place(y, filt(noise(0.8), "hp", 6000) * env(0.8, 0.01, 0.3) * 0.15, 0.6); S["stage_clear"] = verb(y, 0.9, 0.3)
t = tt(1.5); y = sweep(150, 1600, 1.5, "tri") * adsr(1.5, 0.3, 0.4, 0.8, 0.3) * 0.3 * (0.7 + 0.3 * np.sin(2 * np.pi * 14 * t)); place(y, arp([79, 84, 88, 91, 96], 0.09, 0.4, "bell", 0.25), 0.5); S["portal"] = verb(y, 0.8, 0.35)
S["fail"] = verb(arp([64, 60, 57, 52], 0.12, 0.35, "synth", 0.45), 0.5, 0.2)
y = blank(1.0); place(y, sweep(150, 1100, 0.45, "square") * adsr(0.45, 0.35, 0.1, 0.9, 0.05) * 0.2, 0); place(y, synth(72, 0.45) * 0.5, 0.42); place(y, synth(79, 0.45) * 0.4, 0.42); place(y, synth(84, 0.45) * 0.3, 0.42); place(y, thud(130, 50, 0.25) * 0.6, 0.42); S["start"] = verb(y, 0.5, 0.2)
y = blank(2.2); place(y, brass(38, 1.8, 850) * 0.8, 0); place(y, brass(45, 1.8, 850) * 0.5, 0); place(y, sweep(52, 38, 2.0) * adsr(2.0, 0.2, 0.6, 0.8, 0.4) * 0.7, 0); place(y, thud(85, 28, 0.9), 0, 0.85); S["boss"] = verb(y, 1.0, 0.3)
y = blank(0.5); [place(y, sweep(1250, 1250, 0.12, "square", "lin") * env(0.12, 0.003, 0.09) * 0.35, i * 0.17) for i in range(2)]; S["warn"] = y
S["combo"] = arp([79, 84, 88, 91], 0.035, 0.18, "synth", 0.4)
y = blank(0.06); place(y, burst(0.02, 2000, 7000, 0.0005, 0.005), 0, 0.5); place(y, sweep(1500, 1000, 0.03, "square") * env(0.03, 0.001, 0.01) * 0.25, 0); S["tap"] = y
S["open"] = whoosh(0.3, 450, 2600, 0.7)
y = blank(0.55); [place(y, sweep(mtof(m), mtof(m), 0.08, "square", "lin") * env(0.08, 0.002, 0.06) * 0.3, i * 0.06) for i, m in enumerate([84, 91, 96])]; place(y, metal(3000, 0.12) * 0.12, 0); S["buy"] = y
S["upgrade"] = verb(arp([67, 72, 76, 79, 84, 88], 0.05, 0.22), 0.4, 0.2)
y = blank(0.35); place(y, metal(1600, 0.25) * 0.4, 0.02); place(y, burst(0.03, 1500, 6000), 0, 0.5); S["equip"] = y
S["whoosh"] = whoosh(0.32, 280, 1900, 0.8)

src = open(os.path.join(HERE, "..", "src", "hunt", "sound.ts"), encoding="utf-8").read()
arr = src[src.index("export const HUNT_SFX = ["): src.index("] as const;")]
import re
names = re.findall(r'"([a-z_]+)"', arr)
missing = [n for n in names if n not in S]
assert not missing, missing
for n in names: write(n, S[n])
print("done:", len(names), "sounds")
