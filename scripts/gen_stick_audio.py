"""Stickman Neonstrike sound effects, synthesised from scratch (numpy + scipy; no samples, all original): blade
swings light and heavy, slash hits and crits, clangs and bullet deflects, the blaster, SMG, scatter cannon, rail rifle,
minigun, rockets, photon beam and arc caster; grenades, cluster bombs, the EMP, the orbital lance, the black hole and
shadow clones; explosions, jumps, landings, dashes, footsteps, hurts, punches, kicks, ragdoll thuds and glitch-outs;
enemy shots, the sniper's lock and crack, drones and jetpacks, throws, the boss's slam and roar, laser walls, cages,
pylons and the core alarm; gems, lives, medkits, power-ups, zone and stage fanfares, the portal, a failed zone, the
start, the boss horn, warnings, combo stings and the menu sounds. The music is played live in the game
(src/stick/music.ts).

usage: python scripts/gen_stick_audio.py [out-dir]          (default: public/audio/arcade)
  Files: sfx_stick_<name>.mp3 (mono). Needs ffmpeg on PATH or the imageio-ffmpeg package.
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
RNG = np.random.default_rng(20261204)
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
    tmp = os.path.join(tempfile.gettempdir(), f"stick_{name}.wav")
    with wave.open(tmp, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    dst = os.path.join(OUT, f"sfx_stick_{name}.mp3")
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
# ---------------------------------------------------------------- blades
y = whoosh(0.24, 500, 2600); place(y, bell(3400, 0.12, 0.5) * 0.08, 0.06); S["swing"] = y
y = whoosh(0.36, 260, 1400, 1.2); place(y, sweep(180, 90, 0.3) * env(0.3, 0.02, 0.15) * 0.4, 0.04); S["swing_heavy"] = y
y = blank(0.3); place(y, burst(0.06, 2500, 9000, 0.0005, 0.02), 0, 1.0); place(y, thud(220, 80, 0.12) * 0.8, 0); place(y, metal(2200, 0.18) * 0.18, 0.005); S["slash_hit"] = y
y = blank(0.6); place(y, burst(0.08, 2000, 10000, 0.0005, 0.03), 0); place(y, thud(160, 40, 0.35) * 1.1, 0); place(y, metal(1800, 0.4) * 0.25, 0); place(y, arp([88, 95, 100], 0.03, 0.2, "bell", 0.2), 0.05); S["slash_crit"] = verb(y, 0.5, 0.2)
y = blank(0.5); place(y, metal(1350, 0.45), 0, 0.7); place(y, burst(0.04, 3000, 9000), 0, 0.6); S["clang"] = y
y = blank(0.4); place(y, sweep(4200, 2400, 0.3) * env(0.3, 0.001, 0.1) * 0.6, 0); place(y, metal(2600, 0.25) * 0.3, 0); place(y, whoosh(0.15, 1500, 4000, 0.6), 0.02); S["deflect"] = y
# ---------------------------------------------------------------- guns
y = blank(0.16); place(y, zap(1900, 380, 0.12), 0, 0.5); place(y, burst(0.03, 2000, 8000, 0.0005, 0.008), 0, 0.5); place(y, thud(260, 120, 0.05) * 0.5, 0); S["gun_blaster"] = filt(y, "hp", 140)
y = blank(0.08); place(y, zap(2400, 900, 0.06), 0, 0.45); place(y, burst(0.03, 2500, 9000, 0.0005, 0.006), 0, 0.4); S["gun_smg"] = y
y = blank(0.45); place(y, thud(150, 45, 0.25), 0, 1.0); place(y, burst(0.25, 300, 5000, 0.001, 0.07), 0, 0.9); place(y, zap(1200, 200, 0.2, "saw") * 0.25, 0.01); S["gun_shotgun"] = verb(y, 0.35, 0.15)
y = blank(0.55); place(y, burst(0.04, 1500, 12000, 0.0003, 0.01), 0, 1.0); place(y, sweep(3200, 180, 0.5) * env(0.5, 0.001, 0.18) * 0.7, 0); place(y, thud(200, 60, 0.2) * 0.6, 0); S["gun_rail"] = verb(y, 0.4, 0.15)
y = blank(0.06); place(y, zap(2100, 1000, 0.045), 0, 0.4); place(y, burst(0.03, 1500, 7000, 0.0005, 0.007), 0, 0.5); S["gun_minigun"] = y
y = blank(0.7); place(y, filt(noise(0.6), "lp", 1500) * adsr(0.6, 0.05, 0.3, 0.5, 0.3), 0, 0.8); place(y, thud(120, 60, 0.2), 0, 0.8); place(y, sweep(300, 900, 0.5, "saw") * env(0.5, 0.02, 0.25) * 0.15, 0); S["gun_rocket"] = y
t = tt(0.35); y = (sweep(220, 230, 0.35, "saw", "lin") * 0.4 + sweep(441, 445, 0.35, "saw", "lin") * 0.3) * (0.7 + 0.3 * np.sin(2 * np.pi * 30 * t)); y = filt(y, "lp", 3500) + filt(noise(0.35), "hp", 5000) * 0.15; S["gun_laser"] = y * adsr(0.35, 0.01, 0.1, 0.9, 0.05)
y = blank(0.3); [place(y, burst(0.02, 2000, 10000, 0.0003, 0.006) * (0.5 + RNG.random() * 0.5), RNG.random() * 0.22) for _ in range(9)]; place(y, sweep(90, 85, 0.3, "square", "lin") * env(0.3, 0.005, 0.12) * 0.25, 0); S["gun_tesla"] = y
# ---------------------------------------------------------------- specials
y = blank(0.35); place(y, whoosh(0.25, 400, 1400, 0.6), 0); place(y, metal(3200, 0.06) * 0.3, 0.24); S["grenade"] = y
y = blank(1.2); [place(y, explosion(0.5, 90, 3200) * 0.5, 0.05 + i * 0.16 + RNG.random() * 0.05) for i in range(5)]; S["cluster"] = y
y = blank(1.3); place(y, sweep(300, 2400, 0.45, "saw") * adsr(0.45, 0.3, 0.1, 0.9, 0.02) * 0.25, 0); place(y, burst(0.5, 500, 9000, 0.001, 0.2), 0.45, 1.0); place(y, thud(90, 30, 0.7) * 1.1, 0.45); place(y, sweep(120, 60, 0.8, "square") * env(0.8, 0.01, 0.3) * 0.2, 0.45); S["emp"] = verb(y, 0.8, 0.25)
y = blank(2.0); place(y, sweep(60, 160, 0.5) * adsr(0.5, 0.4, 0.1, 1, 0.05) * 0.6, 0); place(y, filt(noise(1.5), "bp", (300, 4000)) * adsr(1.5, 0.05, 0.4, 0.8, 0.4) * 0.8, 0.45); place(y, sweep(800, 700, 1.5, "saw", "lin") * adsr(1.5, 0.02, 0.4, 0.7, 0.4) * 0.15, 0.45); place(y, thud(100, 30, 0.6) * 1.2, 0.45); S["orbital"] = verb(y, 0.9, 0.25)
t = tt(2.6); y = sweep(160, 35, 2.6) * (0.6 + 0.4 * np.sin(2 * np.pi * (3 + t * 4) * t)) * adsr(2.6, 0.3, 0.5, 0.9, 0.3); y = y + filt(noise(2.6), "bp", (200, 900)) * 0.25 * np.sin(np.pi * t / 2.6); S["blackhole"] = verb(y, 0.8, 0.3)
y = blank(0.9); place(y, arp([76, 83, 88, 95], 0.06, 0.4, "bell", 0.3), 0); place(y, whoosh(0.5, 800, 3500, 0.5), 0.1); place(y, sweep(400, 1600, 0.4, "tri") * env(0.4, 0.05, 0.2) * 0.2, 0); S["clones"] = verb(y, 0.6, 0.3)
S["boom"] = explosion(0.95)
S["boom_big"] = explosion(1.9, 50, 2000)
# ---------------------------------------------------------------- body
y = blank(0.22); place(y, whoosh(0.18, 600, 1800, 0.5), 0); place(y, thud(160, 100, 0.06) * 0.4, 0); S["jump"] = y
y = blank(0.25); place(y, thud(110, 45, 0.18), 0, 0.9); place(y, burst(0.12, 200, 2000, 0.002, 0.04) * 0.5, 0); S["land"] = y
y = blank(0.3); place(y, whoosh(0.26, 3200, 700, 1.0), 0); place(y, sweep(900, 300, 0.2, "tri") * env(0.2, 0.01, 0.08) * 0.25, 0); S["dash"] = y
y = blank(0.08); place(y, thud(150, 90, 0.05) * 0.6, 0); place(y, burst(0.03, 1000, 4000, 0.001, 0.008) * 0.3, 0); S["step"] = y
y = blank(0.4); place(y, thud(180, 60, 0.18), 0, 0.9); place(y, burst(0.06, 800, 4000, 0.001, 0.02), 0, 0.6); place(y, zap(700, 140, 0.3, "square") * 0.25, 0.02); S["hurt"] = y
y = blank(0.2); place(y, thud(200, 70, 0.1), 0, 1.0); place(y, burst(0.04, 600, 3500, 0.0008, 0.012), 0, 0.8); S["punch"] = y
y = blank(0.24); place(y, thud(150, 55, 0.14), 0, 1.0); place(y, burst(0.05, 400, 2500, 0.001, 0.015), 0, 0.7); S["kick"] = y
y = blank(0.35); place(y, thud(95, 35, 0.25), 0, 1.0); place(y, filt(noise(0.2), "lp", 900) * env(0.2, 0.003, 0.06) * 0.6, 0); place(y, thud(80, 35, 0.15) * 0.5, 0.12); S["thud"] = y
y = blank(0.32)
for i in range(10): place(y, sweep(400 + RNG.random() * 2400, 300 + RNG.random() * 3000, 0.025, "square", "lin") * 0.3, i * 0.028)
place(y, filt(noise(0.3), "hp", 3000) * env(0.3, 0.005, 0.1) * 0.2, 0); S["glitch"] = y
# ---------------------------------------------------------------- enemies
y = blank(0.18); place(y, zap(1100, 260, 0.14), 0, 0.5); place(y, burst(0.03, 1500, 6000, 0.0005, 0.01), 0, 0.4); S["enemy_shot"] = y
y = blank(1.0); [place(y, sweep(1800 + i * 300, 1800 + i * 300, 0.06, "sine", "lin") * env(0.06, 0.002, 0.04) * 0.5, [0, 0.4, 0.68, 0.86][i]) for i in range(4)]; S["sniper_lock"] = y
y = blank(0.8); place(y, burst(0.05, 1200, 12000, 0.0003, 0.012), 0, 1.0); place(y, thud(240, 60, 0.2) * 0.8, 0); place(y, filt(noise(0.7), "lp", 1200) * env(0.7, 0.01, 0.25) * 0.35, 0.02); S["sniper_shot"] = verb(y, 0.6, 0.25)
t = tt(0.7); y = (sweep(180, 180, 0.7, "saw", "lin") * 0.3 + sweep(362, 362, 0.7, "saw", "lin") * 0.2) * (0.6 + 0.4 * np.sin(2 * np.pi * 42 * t)); S["drone"] = filt(y, "lp", 2200) * adsr(0.7, 0.08, 0.2, 0.8, 0.2)
y = filt(noise(0.6), "bp", (300, 2600)) * adsr(0.6, 0.03, 0.2, 0.7, 0.2); place(y, thud(90, 60, 0.3) * 0.4, 0); S["jet"] = y
S["throw"] = whoosh(0.28, 500, 1600, 0.8)
y = blank(1.1); place(y, thud(80, 25, 0.8) * 1.3, 0); place(y, filt(noise(1.0), "lp", 600) * env(1.0, 0.005, 0.35), 0, 0.9); place(y, burst(0.2, 300, 3000, 0.001, 0.06) * 0.6, 0); S["slam"] = verb(y, 0.7, 0.2)
t = tt(1.5); f = 140 * (1 + 0.15 * np.sin(2 * np.pi * 9 * t)) * np.linspace(1.2, 0.7, n_(1.5)); ph = 2 * np.pi * np.cumsum(f) / SR
y = np.tanh((2 * ((ph / (2 * np.pi)) % 1) - 1) * 3) * 0.6 + filt(noise(1.5), "bp", (200, 1500)) * 0.4; y = filt(y, "bp", (120, 2600)) * adsr(1.5, 0.15, 0.4, 0.85, 0.4); S["roar"] = verb(y, 0.8, 0.25)
y = blank(0.9); place(y, sweep(80, 400, 0.6, "saw") * adsr(0.6, 0.4, 0.1, 0.9, 0.05) * 0.3, 0); place(y, zap(2400, 600, 0.3) * 0.3, 0.55); place(y, filt(noise(0.3), "hp", 4000) * env(0.3, 0.002, 0.1) * 0.3, 0.55); S["laser_wall"] = y
y = blank(0.7); [place(y, metal(900 + RNG.random() * 1200, 0.3) * 0.25, RNG.random() * 0.25) for _ in range(6)]; place(y, thud(140, 60, 0.2) * 0.7, 0); S["cage"] = y
y = blank(1.6); place(y, sweep(1600, 120, 0.7, "saw") * env(0.7, 0.01, 0.35) * 0.3, 0); place(y, explosion(1.2, 60, 2400), 0.55); S["pylon"] = y
y = blank(0.9); [place(y, sweep(880 if i % 2 == 0 else 660, 880 if i % 2 == 0 else 660, 0.2, "square", "lin") * env(0.2, 0.005, 0.15) * 0.35, i * 0.22) for i in range(4)]; S["core_alarm"] = y
# ---------------------------------------------------------------- pickups and stings
y = blank(0.35); place(y, bell(mtof(93), 0.3, 1.3) * 0.5, 0); place(y, bell(mtof(100), 0.3, 1.3) * 0.4, 0.05); S["gem"] = y
S["life"] = verb(arp([76, 81, 85, 88, 93], 0.07, 0.45, "bell", 0.45), 0.5, 0.25)
S["medkit"] = verb(arp([72, 79, 84], 0.08, 0.4, "bell", 0.4), 0.4, 0.2)
y = arp([67, 71, 74, 79, 83, 86], 0.045, 0.14); place(y, whoosh(0.3, 600, 3000, 0.3), 0); S["power"] = y
y = blank(0.9); place(y, whoosh(0.4, 400, 2400, 0.6), 0); place(y, brass(64, 0.35) * 0.6, 0.3); place(y, brass(71, 0.35) * 0.5, 0.3); place(y, thud(120, 50, 0.3) * 0.6, 0.3); S["zone"] = verb(y, 0.6, 0.2)
S["zone_clear"] = verb(arp([72, 76, 79, 84], 0.08, 0.3), 0.5, 0.2)
y = blank(2.0); place(y, arp([67, 72, 76, 79, 84], 0.09, 0.3), 0); [place(y, brass(m, 0.9, 3200) * 0.4, 0.5) for m in (72, 76, 79, 84)]; place(y, thud(110, 45, 0.5) * 0.7, 0.5); place(y, filt(noise(0.8), "hp", 6000) * env(0.8, 0.01, 0.3) * 0.15, 0.5); S["stage_clear"] = verb(y, 0.8, 0.25)
t = tt(1.4); y = sweep(200, 1800, 1.4, "tri") * adsr(1.4, 0.3, 0.4, 0.8, 0.3) * 0.3 * (0.7 + 0.3 * np.sin(2 * np.pi * 12 * t)); place(y, arp([84, 88, 91, 96], 0.1, 0.4, "bell", 0.25), 0.4); S["portal"] = verb(y, 0.8, 0.35)
S["fail"] = verb(arp([67, 63, 60, 55], 0.12, 0.35, "synth", 0.45), 0.5, 0.2)
y = blank(0.9); place(y, sweep(200, 1200, 0.4, "saw") * adsr(0.4, 0.3, 0.1, 0.9, 0.05) * 0.25, 0); place(y, synth(72, 0.4) * 0.5, 0.38); place(y, synth(79, 0.4) * 0.4, 0.38); place(y, thud(130, 50, 0.25) * 0.6, 0.38); S["start"] = verb(y, 0.5, 0.2)
y = blank(2.0); place(y, brass(40, 1.6, 900) * 0.8, 0); place(y, brass(47, 1.6, 900) * 0.5, 0); place(y, sweep(55, 40, 1.8) * adsr(1.8, 0.2, 0.6, 0.8, 0.4) * 0.7, 0); place(y, thud(90, 30, 0.8), 0, 0.8); S["boss"] = verb(y, 0.9, 0.3)
y = blank(0.5); [place(y, sweep(1400, 1400, 0.12, "square", "lin") * env(0.12, 0.003, 0.09) * 0.35, i * 0.18) for i in range(2)]; S["warn"] = y
S["combo"] = arp([84, 88, 91, 96], 0.035, 0.18, "bell", 0.4)
y = blank(0.06); place(y, burst(0.02, 2000, 7000, 0.0005, 0.005), 0, 0.5); place(y, sweep(1800, 1200, 0.03) * env(0.03, 0.001, 0.01) * 0.3, 0); S["tap"] = y
S["open"] = whoosh(0.3, 500, 2800, 0.7)
y = blank(0.55); place(y, bell(mtof(91), 0.4) * 0.4, 0); place(y, bell(mtof(96), 0.4) * 0.4, 0.07); place(y, metal(3000, 0.12) * 0.15, 0); S["buy"] = y
S["upgrade"] = verb(arp([72, 76, 79, 84, 88], 0.05, 0.22), 0.4, 0.2)
y = blank(0.35); place(y, metal(1700, 0.25) * 0.4, 0.02); place(y, burst(0.03, 1500, 6000), 0, 0.5); S["equip"] = y
S["whoosh"] = whoosh(0.32, 300, 2000, 0.8)

names = ["swing", "swing_heavy", "slash_hit", "slash_crit", "clang", "deflect", "gun_blaster", "gun_smg", "gun_shotgun", "gun_rail", "gun_minigun", "gun_rocket", "gun_laser", "gun_tesla",
         "grenade", "cluster", "emp", "orbital", "blackhole", "clones", "boom", "boom_big", "jump", "land", "dash", "step", "hurt", "punch", "kick", "thud", "glitch",
         "enemy_shot", "sniper_lock", "sniper_shot", "drone", "jet", "throw", "slam", "roar", "laser_wall", "cage", "pylon", "core_alarm", "gem", "life", "medkit", "power",
         "zone", "zone_clear", "stage_clear", "portal", "fail", "start", "boss", "warn", "combo", "tap", "open", "buy", "upgrade", "equip", "whoosh"]
missing = [n for n in names if n not in S]
assert not missing, missing
for n in names: write(n, S[n])
print("done:", len(names), "sounds")
