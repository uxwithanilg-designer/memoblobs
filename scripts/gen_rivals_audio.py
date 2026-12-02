"""Blockshot Rivals sound effects, synthesised from scratch (numpy + scipy; no samples, all original): a voice for every
gun (the Brick AR, the Tri-Burst's three-round bark, the Kilo-47, the Zip SMG, the Boomstick and its pump, the Longbolt
sniper and its bolt, the Marksman, the Hammer LMG, the Pulse Rifle's zap, the Neon Bow's twang, the Splat Cannon's
thwomp, the Pocket Pistol, the Hand Cannon, whistling shuriken, the Spinner minigun, the Blockrocket, the Party Popper and
the Prism Beam), magazines, bolts and swaps, blades (slash, hit, heavy swing, the katana's ring), throwables (throw,
bounce, two sizes of explosion, the flashbang's crack and ringing, smoke hiss, a sticky bomb's squelch and beep, shock,
fire), hits, headshot tinks, kill and headshot-kill dings, ricochets and bullets whizzing past, hurts, being knocked
out and respawning; footsteps, jumps, landings, slides, jump pads, dashes and jetpacks; the agents' powers; the games
(flags taken, dropped, returned and captured, zones ticking, taken and lost, the bomb planted, ticking, beeping, defused
and going off, the VIP, bounties, the hill moving, the supply plane and its crate, pickups); the night's stings (round
start airhorns, round won and lost, match point, kill streaks, first blood, the champion's entrance and fall, the
countdown, GO, the referee's whistle); the crowd (cheers, a big roar, an "aww", applause); menu sounds; and each
arena's ambience (the stadium murmur, the city, wind, gulls, waves, birds, jungle, lava, drips, a hum, an owl, ice,
desert wind, space, gears and chimes). The music is composed live in the game (src/rivals/music.ts).

usage: python scripts/gen_rivals_audio.py [out-dir]          (default: public/audio/arcade)
  Files: sfx_rivals_<name>.mp3 (mono). Needs ffmpeg on PATH or the imageio-ffmpeg package.
  RIVALS_ONLY=a,b only writes those sounds.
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
    tmp = os.path.join(tempfile.gettempdir(), f"rivals_{name}.wav")
    with wave.open(tmp, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    dst = os.path.join(OUT, f"sfx_rivals_{name}.mp3")
    subprocess.run([ffmpeg(), "-y", "-hide_banner", "-loglevel", "error", "-i", tmp, "-codec:a", "libmp3lame", "-b:a", "96k", "-ac", "1", dst], check=True)
    os.remove(tmp)
    print("sfx", name, round(len(y) / SR, 2), "s", flush=True)




# ---------------------------------------------------------------- guns
def gun(body_lo, body_hi, dec, thump_f=(160, 50), thump_g=0.8, crack=0.6, tail=0.25, d=0.5, wet=0.18, ring=0.0, ring_f=2600):
    y = crunch(d, body_lo, body_hi, dec, 1.0, grains=3)
    y = mx(y, filt(noise(0.012), "hp", 3200) * env(0.012, 0.0003, 0.004) * crack)
    y = mx(y, thud(thump_f[0], thump_f[1], min(d, 0.25), thump_g))
    y = mx(y, filt(noise(d), "lp", 800) * env(d, 0.01, tail) * 0.25)
    if ring: y = mx(y, bell(ring_f, min(d, 0.3), 1.2) * ring)
    return verb(y, 0.55, wet)


def g_shotgun():
    y = gun(140, 3200, 0.1, (110, 36), 1.3, 0.9, 0.4, 0.75, 0.26)
    pump = mx(crunch(0.05, 700, 3800, 0.02, 0.55), place(blank(0.22), crunch(0.06, 500, 2600, 0.02, 0.6), 0.13))
    return place(np.concatenate([y, blank(0.42)]), pump, 0.4, 0.5)


def g_sniper():
    crack = mx(crunch(1.2, 80, 7000, 0.07, 1.0, 6), thud(120, 30, 0.6, 1.4), filt(noise(0.02), "hp", 4000) * env(0.02, 0.0002, 0.006) * 1.2)
    rumble = filt(noise(1.4), "lp", 300) * env(1.4, 0.02, 0.5) * 0.6
    bolt = place(blank(1.4), mx(crunch(0.05, 900, 4000, 0.02, 0.4), place(blank(0.2), crunch(0.05, 700, 3500, 0.02, 0.45), 0.12)), 0.75)
    return verb(mx(crack, rumble, bolt), 1.4, 0.32)


def g_pumpkin(): return mx(thud(240, 80, 0.25, 1.1), filt(noise(0.2), "lp", 900) * env(0.2, 0.002, 0.05) * 0.8, crunch(0.15, 300, 1600, 0.04, 0.5), sweep(500, 220, 0.12) * env(0.12, 0.002, 0.04) * 0.3)
def g_crystal(): return mx(crunch(0.3, 2600, 10000, 0.07, 0.8, 12), *[place(blank(0.4), bell(mtof(m), 0.25) * 0.22, i * 0.02) for i, m in enumerate((88, 95, 100))], sweep(1500, 400, 0.2, "tri") * env(0.2, 0.001, 0.06) * 0.25)
def g_frost(): return mx(filt(noise(0.35), "bp", (3200, 10000)) * adsr(0.35, 0.01, 0.1, 0.6, 0.15) * 0.7, bell(2600, 0.3) * 0.16, sweep(1400, 1800, 0.35) * env(0.35, 0.01, 0.15) * 0.18)
def g_lava(): return mx(filt(noise(0.45), "bp", (150, 2000)) * adsr(0.45, 0.02, 0.2, 0.75, 0.15), filt(noise(0.45), "lp", 260) * env(0.45, 0.02, 0.2) * 0.7, *[place(blank(0.45), sweep(260, 520, 0.05) * env(0.05, 0.004, 0.02) * 0.3, RNG.random() * 0.35) for _ in range(5)])
def g_rail():
    charge = sweep(260, 2600, 0.24, "saw") * np.linspace(0, 1, n_(0.24)) * 0.3
    shot = mx(crunch(0.6, 100, 6000, 0.12, 1.0), sweep(3200, 180, 0.5, "sine") * env(0.5, 0.001, 0.15) * 0.6, thud(140, 40, 0.4, 1.2))
    return verb(np.concatenate([filt(charge, "lp", 6000), shot]), 0.9, 0.3)
def g_bazooka(): return verb(mx(thud(140, 45, 0.3, 1.0), filt(noise(0.9), "bp", (250, 2800)) * adsr(0.9, 0.02, 0.3, 0.5, 0.4) * 0.8, crunch(0.1, 700, 5000, 0.03, 0.6)), 0.6, 0.2)
def g_laser(): return mx(sweep(1700, 1600, 0.3, "saw") * adsr(0.3, 0.005, 0.1, 0.6, 0.1) * 0.25, filt(noise(0.3), "bp", (4000, 10000)) * env(0.3, 0.005, 0.15) * 0.3, tone(3400, 0.3) * env(0.3, 0.005, 0.08) * 0.2)
def g_tnt(): return verb(mx(thud(85, 22, 0.9, 1.6), crunch(1.0, 50, 2500, 0.3, 1.0, 10), sweep(700, 50, 0.8, "saw") * env(0.8, 0.002, 0.3) * 0.4), 1.2, 0.3)


def explosion(d, lo, dec, sub, g_sub=1.2, grains=14):
    y = mx(crunch(d, 40, 5000, dec, 1.0, grains), thud(sub, 22, min(d, 0.9), g_sub), filt(noise(d), "lp", 220) * env(d, 0.01, dec * 1.8) * 0.9)
    # chunks of earth raining back down
    for _ in range(8): place(y, crunch(0.05, 300, 2500, 0.015, 0.25), d * 0.3 + RNG.random() * d * 0.5)
    return verb(y, 1.0 + d * 0.5, 0.3)


def ice(): return mx(*[place(blank(0.5), bell(2200 + RNG.random() * 3000, 0.25) * 0.3, RNG.random() * 0.25) for _ in range(6)], crunch(0.5, 2000, 9000, 0.1, 0.6, 20))
def shock(): return mx(crunch(0.45, 2600, 11000, 0.1, 0.9, 30), sweep(62, 46, 0.45, "saw") * env(0.45, 0.001, 0.2) * 0.4)
def vortex(): return mx(sweep(70, 700, 1.2, "saw") * adsr(1.2, 0.4, 0.4, 0.8, 0.3) * 0.25, filt(noise(1.2), "bp", (300, 1500)) * adsr(1.2, 0.5, 0.3, 0.8, 0.3) * 0.6, bell(mtof(81), 1.0) * 0.1)


FORM = {"u": (350, 800, 2400), "a": (750, 1150, 2600), "o": (500, 900, 2500), "e": (400, 2000, 2550), "i": (300, 2300, 3000)}


def voice(f0, f1, d, vowel="u", rough=0.3, breath=0.25, wob=4.0, wob_d=0.06, g=1.0):
    t = tt(d)
    f = f0 * (f1 / f0) ** (t / d) * (1 + np.sin(2 * np.pi * wob * t) * wob_d)
    ph = 2 * np.pi * np.cumsum(f) / SR
    src = 2 * ((ph / (2 * np.pi)) % 1) - 1
    if rough: src *= 1 + rough * np.sin(2 * np.pi * (38 + RNG.random() * 20) * t)
    src = src + noise(d) * breath
    f1_, f2_, f3_ = FORM[vowel]
    y = filt(src, "bp", (f1_ * 0.7, f1_ * 1.3)) + filt(src, "bp", (f2_ * 0.8, f2_ * 1.2)) * 0.5 + filt(src, "bp", (f3_ * 0.85, f3_ * 1.15)) * 0.25
    return y * adsr(d, 0.05, d * 0.4, 0.7, d * 0.3) * g


def blocky(d, f0=600, steps=5, g=1.0):
    """a pixel pop: a quick falling staircase of square blips (mobs breaking into blocks)"""
    y = blank(d)
    for i in range(steps): place(y, tone(f0 * (0.8 ** i), d / steps, "square") * env(d / steps, 0.001, d / steps * 0.5) * 0.35 * g, i * d / steps)
    return filt(y, "lp", 5000)


# ---------------------------------------------------------------- the list
def crowd(d, k=1.0, n=26, vowels="aeo", rise=0.2, fall=0.4, lo=1.0):
    """a stadium crowd: many voices at random pitches, a wash of breath, a swell"""
    y = blank(d)
    for _ in range(n):
        f = (150 + RNG.random() * 260) * lo
        dd = d * (0.5 + RNG.random() * 0.5)
        place(y, voice(f, f * (0.9 + RNG.random() * 0.25), dd, vowels[int(RNG.random() * len(vowels))], 0.25, 0.5, 4 + RNG.random() * 3, 0.05, 0.22), RNG.random() * (d - dd))
    y = mx(y, filt(noise(d), "bp", (400, 3200)) * 0.35)
    return y * adsr(d, rise, d * 0.5, 0.7, fall) * k


def claps(d, n=60, g=1.0):
    y = blank(d)
    for _ in range(n): place(y, filt(noise(0.025), "bp", (900, 5000)) * env(0.025, 0.0008, 0.008) * (0.3 + RNG.random() * 0.7), RNG.random() * (d - 0.03))
    return y * g


def airhorn(m, d):
    f = mtof(m)
    y = sum(sweep(f * r, f * r, d, "saw", "lin") * a for r, a in ((1, 0.6), (1.5, 0.4), (2.0, 0.3), (2.52, 0.25)))
    return filt(y, "lp", 3600) * adsr(d, 0.01, 0.1, 0.85, 0.05)


def fanfare(notes, gap=0.11, last=0.8, base=0.0, d=2.2):
    y = blank(d)
    for i, m in enumerate(notes[:-1]): place(y, brass(m, 0.4) * 0.5, base + i * gap)
    place(y, brass(notes[-1], last) * 0.7, base + (len(notes) - 1) * gap)
    place(y, brass(notes[-1] - 12, last) * 0.4, base + (len(notes) - 1) * gap)
    return y


def S():
    s = {}
    # ---- guns
    s["ar"] = gun(320, 6800, 0.05, (190, 62), 0.75, 0.95, 0.18, 0.4, 0.16, 0.04, 2800)
    one = gun(360, 7000, 0.035, (200, 70), 0.6, 0.85, 0.1, 0.18, 0.1)
    s["burst"] = verb(mx(one, place(blank(0.5), one, 0.075), place(blank(0.5), one, 0.15)), 0.5, 0.15)
    s["kilo"] = gun(250, 5400, 0.065, (150, 48), 1.0, 0.95, 0.24, 0.46, 0.18)
    s["smg"] = gun(650, 6200, 0.028, (210, 95), 0.4, 0.6, 0.08, 0.2, 0.1)
    s["shotgun"] = g_shotgun()
    s["sniper"] = g_sniper()
    s["dmr"] = gun(280, 7000, 0.07, (150, 45), 1.0, 1.0, 0.3, 0.6, 0.22, 0.05, 2400)
    s["lmg"] = gun(220, 4700, 0.06, (150, 45), 0.95, 0.7, 0.16, 0.38, 0.16)
    s["pulse"] = mx(gun(600, 8000, 0.03, (240, 110), 0.4, 0.5, 0.08, 0.22, 0.1), zap(2200, 500, 0.14, "saw", 7000) * 0.5)
    s["bow"] = mx(sweep(240, 170, 0.2, "saw") * env(0.2, 0.002, 0.07) * 0.3, filt(noise(0.35), "bp", (900, 5000)) * env(0.35, 0.04, 0.1) * 0.6, thud(320, 160, 0.05, 0.3))
    s["paint"] = mx(thud(320, 120, 0.12, 0.9), filt(noise(0.15), "lp", 1400) * env(0.15, 0.002, 0.04) * 0.6, sweep(700, 1400, 0.06) * env(0.06, 0.002, 0.02) * 0.3)
    s["pistol"] = gun(420, 5200, 0.04, (230, 85), 0.6, 0.75, 0.12, 0.35, 0.14, 0.05, 3400)
    s["cannon"] = gun(200, 6000, 0.08, (140, 40), 1.2, 1.1, 0.35, 0.7, 0.26, 0.06, 2200)
    s["star"] = mx(filt(noise(0.22), "bp", (2200, 9000)) * env(0.22, 0.02, 0.06) * 0.7, bell(4200, 0.1) * 0.2)
    s["minigun"] = gun(520, 5600, 0.024, (205, 92), 0.4, 0.6, 0.06, 0.16, 0.08)
    s["rocket"] = g_bazooka()
    s["popper"] = mx(g_pumpkin(), sweep(900, 1700, 0.12, "square") * env(0.12, 0.002, 0.05) * 0.15)
    s["laser"] = g_laser()
    # ---- handling
    s["magOut"] = mx(crunch(0.07, 900, 5000, 0.02, 0.7), place(blank(0.2), thud(300, 160, 0.05, 0.3), 0.04))
    s["magIn"] = mx(crunch(0.06, 1200, 6000, 0.015, 0.8), place(blank(0.32), mx(crunch(0.05, 700, 4000, 0.015, 0.7), thud(260, 140, 0.05, 0.3)), 0.14), place(blank(0.32), bell(3600, 0.05) * 0.12, 0.15))
    s["pump"] = mx(crunch(0.06, 600, 3400, 0.02, 0.7), place(blank(0.3), crunch(0.07, 450, 2600, 0.02, 0.8), 0.15), place(blank(0.3), thud(180, 90, 0.06, 0.4), 0.16))
    s["bolt"] = mx(crunch(0.05, 900, 4000, 0.02, 0.6), place(blank(0.3), crunch(0.05, 700, 3500, 0.02, 0.7), 0.14), place(blank(0.3), bell(2800, 0.05) * 0.1, 0.15))
    s["dry"] = mx(crunch(0.03, 2500, 9000, 0.006, 0.8), tone(1800, 0.02) * env(0.02, 0.0005, 0.006) * 0.3)
    s["swap"] = mx(crunch(0.06, 1400, 6000, 0.02, 0.6), place(blank(0.24), crunch(0.06, 800, 3800, 0.02, 0.7), 0.13))
    s["drawBow"] = mx(sweep(140, 220, 0.4, "saw") * adsr(0.4, 0.1, 0.2, 0.5, 0.1) * 0.12, filt(noise(0.4), "bp", (300, 1500)) * adsr(0.4, 0.1, 0.2, 0.4, 0.1) * 0.3)
    # ---- blades
    s["slash"] = mx(filt(noise(0.22), "bp", (1800, 9000)) * env(0.22, 0.03, 0.06) * 0.8, sweep(2400, 900, 0.18) * env(0.18, 0.01, 0.05) * 0.12)
    s["slashHit"] = mx(crunch(0.12, 250, 2600, 0.03, 1.0), thud(170, 70, 0.1, 0.7), bell(2100, 0.1) * 0.12)
    s["swing"] = mx(filt(noise(0.35), "bp", (400, 3000)) * env(0.35, 0.06, 0.1) * 0.9, sweep(600, 200, 0.3) * env(0.3, 0.02, 0.1) * 0.15)
    s["katana"] = mx(filt(noise(0.3), "bp", (2500, 11000)) * env(0.3, 0.02, 0.08) * 0.7, bell(3100, 0.35, 1.3) * 0.25)
    # ---- throwables
    s["throw"] = mx(filt(noise(0.25), "bp", (500, 2500)) * env(0.25, 0.04, 0.08) * 0.6, crunch(0.04, 2000, 6000, 0.01, 0.4))
    s["bounce"] = mx(thud(420, 210, 0.08, 0.5), crunch(0.06, 1500, 5000, 0.015, 0.5))
    s["boom"] = explosion(0.9, 40, 0.18, 125, 1.2)
    s["boomBig"] = explosion(1.4, 30, 0.3, 92, 1.5, 22)
    s["flashbang"] = mx(crunch(0.5, 800, 12000, 0.06, 1.0, 6), thud(200, 80, 0.2, 0.8), tone(3600, 2.0) * adsr(2.0, 0.05, 0.4, 0.4, 1.2) * 0.12)
    s["smokeHiss"] = mx(filt(noise(1.8), "bp", (1500, 8000)) * adsr(1.8, 0.05, 0.6, 0.6, 0.6) * 0.7, thud(180, 90, 0.1, 0.4))
    s["stick"] = mx(filt(noise(0.15), "lp", 900) * env(0.15, 0.002, 0.04), sweep(240, 120, 0.12) * env(0.12, 0.002, 0.04) * 0.4)
    s["shock"] = shock()
    s["fire"] = mx(filt(noise(0.8), "bp", (150, 1800)) * adsr(0.8, 0.05, 0.3, 0.6, 0.3), crunch(0.8, 2000, 7000, 0.4, 0.3, 25))
    s["beep"] = tone(2400, 0.06, "square") * env(0.06, 0.001, 0.03) * 0.5
    # ---- hits and fighters
    s["hit"] = mx(crunch(0.08, 300, 3000, 0.02, 0.9), thud(180, 90, 0.06, 0.5), tone(1500, 0.04, "square") * env(0.04, 0.001, 0.012) * 0.15)
    s["head"] = mx(crunch(0.1, 400, 4000, 0.02, 0.8), bell(2600, 0.18, 1.2) * 0.5, tone(3200, 0.05, "square") * env(0.05, 0.001, 0.02) * 0.2)
    s["armor"] = mx(bell(1500, 0.25, 1.5) * 0.5, crunch(0.08, 2000, 8000, 0.02, 0.6))
    s["kill"] = mx(place(blank(0.4), bell(mtof(88), 0.25) * 0.5, 0.0), place(blank(0.4), bell(mtof(95), 0.25) * 0.5, 0.06), thud(140, 60, 0.12, 0.5))
    s["headKill"] = mx(*[place(blank(0.6), bell(mtof(m), 0.35) * 0.45, i * 0.05) for i, m in enumerate((88, 95, 100))], thud(160, 50, 0.15, 0.6), crunch(0.12, 600, 6000, 0.03, 0.4))
    s["cover"] = mx(crunch(0.08, 1100, 7000, 0.015, 0.8), sweep(3200, 1400, 0.12) * env(0.12, 0.001, 0.05) * 0.2)
    s["whiz"] = filt(noise(0.18), "bp", (1500, 6000)) * np.sin(np.pi * np.linspace(0, 1, n_(0.18))) ** 2 * 0.8
    s["hurt"] = mx(voice(250, 190, 0.25, "a", 0.2, 0.3, g=0.6), thud(160, 70, 0.12, 0.6))
    s["hurtBig"] = mx(voice(290, 170, 0.4, "a", 0.3, 0.3, g=0.8), thud(120, 40, 0.3, 1.0), crunch(0.2, 200, 2000, 0.05, 0.6))
    s["grunt"] = mx(voice(170, 130, 0.25, "u", 0.4, 0.3, g=0.6), thud(140, 70, 0.08, 0.4))
    s["down"] = verb(mx(thud(90, 30, 0.8, 1.2), sweep(600, 120, 0.9, "tri") * env(0.9, 0.01, 0.4) * 0.3, *[place(blank(1.4), brass(m, 0.45) * 0.4, 0.3 + i * 0.22) for i, m in enumerate((57, 53, 50))]), 1.0, 0.3)
    s["respawn"] = mx(*[place(blank(0.9), pluck(m, 0.4) * 0.5, i * 0.07) for i, m in enumerate((62, 66, 69, 74, 78))], sweep(300, 1300, 0.6) * env(0.6, 0.2, 0.2) * 0.15)
    s["spawnShield"] = mx(sweep(500, 1400, 0.6, "tri") * adsr(0.6, 0.05, 0.2, 0.5, 0.2) * 0.3, filt(noise(0.6), "bp", (3000, 9000)) * adsr(0.6, 0.05, 0.2, 0.3, 0.2) * 0.2)
    # ---- moving
    s["step"] = mx(thud(105, 58, 0.06, 0.55), crunch(0.05, 400, 3000, 0.012, 0.45))
    s["jump"] = mx(filt(noise(0.15), "bp", (600, 2500)) * env(0.15, 0.02, 0.05) * 0.5, sweep(210, 330, 0.12) * env(0.12, 0.005, 0.05) * 0.3)
    s["land"] = mx(thud(120, 50, 0.15, 0.8), crunch(0.1, 200, 1500, 0.03, 0.5))
    s["slide"] = mx(filt(noise(0.6), "bp", (300, 3000)) * adsr(0.6, 0.02, 0.2, 0.6, 0.2) * 0.8, crunch(0.6, 1500, 6000, 0.3, 0.3, 20))
    s["jumpPad"] = mx(sweep(120, 900, 0.35, "square") * env(0.35, 0.002, 0.15) * 0.25, filt(noise(0.5), "bp", (400, 4000)) * env(0.5, 0.05, 0.15) * 0.6, thud(200, 80, 0.15, 0.7))
    s["dash"] = mx(filt(noise(0.35), "bp", (400, 5000)) * adsr(0.35, 0.02, 0.1, 0.4, 0.15), sweep(950, 210, 0.3) * env(0.3, 0.005, 0.1) * 0.3)
    s["jet"] = mx(filt(noise(0.6), "bp", (200, 2400)) * adsr(0.6, 0.03, 0.2, 0.7, 0.2), thud(90, 60, 0.4, 0.5))
    # ---- powers
    s["ready"] = mx(bell(mtof(86), 0.4) * 0.5, place(blank(0.5), bell(mtof(93), 0.4) * 0.5, 0.08))
    s["overdrive"] = mx(sweep(110, 880, 0.7, "saw") * adsr(0.7, 0.3, 0.2, 0.6, 0.2) * 0.3, *[place(blank(0.8), zap(mtof(m), mtof(m), 0.1, "square", 4000) * 0.3, 0.3 + i * 0.08) for i, m in enumerate((76, 81, 88))])
    s["bubble"] = mx(sweep(320, 950, 0.6, "tri") * adsr(0.6, 0.05, 0.2, 0.6, 0.2) * 0.4, filt(noise(0.6), "bp", (2000, 6000)) * adsr(0.6, 0.05, 0.2, 0.4, 0.2) * 0.3)
    s["blink"] = mx(sweep(2400, 200, 0.35, "tri") * env(0.35, 0.002, 0.12) * 0.4, filt(noise(0.35), "bp", (2000, 8000)) * env(0.35, 0.002, 0.1) * 0.4, bell(mtof(89), 0.3) * 0.2)
    s["heal"] = mx(*[place(blank(0.8), bell(mtof(74 + k), 0.45) * 0.4, k * 0.06) for k in (0, 3, 7, 12, 15)], filt(noise(0.8), "bp", (2000, 7000)) * adsr(0.8, 0.2, 0.3, 0.3, 0.3) * 0.12)
    s["scan"] = verb(mx(bell(mtof(84), 0.8, 0.6) * 0.5, sweep(400, 2400, 0.6, "tri") * env(0.6, 0.01, 0.25) * 0.2), 1.2, 0.45)
    s["airstrikeCall"] = mx(*[place(blank(1.6), tone(1800, 0.08, "square") * env(0.08, 0.002, 0.04) * 0.3, i * 0.14) for i in range(3)], place(blank(1.6), filt(noise(1.2), "bp", (100, 1400)) * adsr(1.2, 0.5, 0.3, 0.6, 0.4) * 0.8, 0.4))
    s["jetpack"] = mx(filt(noise(1.0), "bp", (150, 2600)) * adsr(1.0, 0.05, 0.3, 0.7, 0.3), thud(80, 50, 0.6, 0.6), sweep(90, 260, 1.0, "saw") * adsr(1.0, 0.1, 0.3, 0.5, 0.3) * 0.15)
    s["cloak"] = mx(sweep(1600, 300, 0.6, "tri") * env(0.6, 0.01, 0.25) * 0.35, filt(noise(0.6), "bp", (3000, 9000)) * env(0.6, 0.01, 0.2) * 0.3)
    s["drone"] = mx(sweep(300, 520, 0.6, "saw") * adsr(0.6, 0.1, 0.2, 0.6, 0.2) * 0.25, filt(noise(0.6), "bp", (800, 3000)) * adsr(0.6, 0.1, 0.2, 0.4, 0.2) * 0.3)
    s["zap"] = mx(crunch(0.18, 2600, 11000, 0.05, 0.8, 12), sweep(1200, 300, 0.15, "saw") * env(0.15, 0.001, 0.05) * 0.3)
    s["barrage"] = mx(*[place(blank(1.0), mx(filt(noise(0.3), "bp", (300, 3000)) * env(0.3, 0.01, 0.1) * 0.6, thud(220, 90, 0.08, 0.4)), i * 0.09) for i in range(8)])
    # ---- the games
    s["flagTake"] = mx(brass(67, 0.3, 2600) * 0.5, place(blank(0.7), brass(72, 0.4, 2600) * 0.6, 0.14), crunch(0.1, 800, 4000, 0.03, 0.5))
    s["flagDrop"] = mx(thud(120, 50, 0.2, 0.8), place(blank(0.8), brass(60, 0.5, 1800) * 0.5, 0.1))
    s["flagReturn"] = mx(*[place(blank(0.8), bell(mtof(m), 0.4) * 0.45, i * 0.08) for i, m in enumerate((79, 76, 72))])
    s["flagCapture"] = verb(mx(fanfare([67, 71, 74, 79], 0.1, 0.9, 0.0, 2.0), place(blank(2.0), thud(90, 40, 0.5, 1.0), 0.3)), 1.0, 0.25)
    s["zoneTick"] = mx(tone(1300, 0.04) * env(0.04, 0.001, 0.015) * 0.5, crunch(0.02, 3000, 9000, 0.005, 0.2))
    s["zoneTaken"] = mx(*[place(blank(1.0), pluck(m, 0.5) * 0.55, i * 0.07) for i, m in enumerate((67, 71, 74, 79))], thud(150, 70, 0.15, 0.5))
    s["zoneLost"] = mx(*[place(blank(1.0), pluck(m, 0.5) * 0.55, i * 0.09) for i, m in enumerate((74, 70, 67, 62))])
    s["plant"] = mx(*[place(blank(1.0), tone(2000, 0.06, "square") * env(0.06, 0.001, 0.03) * 0.4, i * 0.16) for i in range(4)], place(blank(1.0), crunch(0.08, 1500, 6000, 0.02, 0.6), 0.7))
    s["defuse"] = mx(crunch(0.06, 2000, 8000, 0.015, 0.7), place(blank(0.6), sweep(900, 300, 0.25) * env(0.25, 0.005, 0.1) * 0.3, 0.05), *[place(blank(0.7), pluck(m, 0.3) * 0.4, 0.2 + i * 0.07) for i, m in enumerate((76, 79, 84))])
    s["bombTick"] = mx(tone(1900, 0.04) * env(0.04, 0.001, 0.015) * 0.6, crunch(0.03, 3000, 9000, 0.006, 0.3))
    s["bombBeep"] = tone(2800, 0.09, "square") * env(0.09, 0.001, 0.05) * 0.5
    s["bombBoom"] = explosion(2.2, 25, 0.5, 68, 1.8, 34)
    s["vipHurt"] = mx(*[place(blank(0.8), zap(mtof(76), mtof(76), 0.15, "square", 3000) * 0.4, i * 0.2) for i in range(3)])
    s["vipSafe"] = mx(*[place(blank(0.9), bell(mtof(m), 0.5) * 0.45, i * 0.09) for i, m in enumerate((74, 78, 81, 86))])
    s["bounty"] = mx(bell(mtof(91), 0.3) * 0.5, place(blank(0.6), bell(mtof(98), 0.3) * 0.5, 0.07), crunch(0.08, 2000, 7000, 0.02, 0.4), place(blank(0.6), thud(200, 100, 0.08, 0.4), 0.1))
    s["hillMove"] = mx(sweep(300, 1200, 0.5, "tri") * env(0.5, 0.05, 0.2) * 0.3, *[place(blank(0.8), bell(mtof(m), 0.4) * 0.35, 0.2 + i * 0.08) for i, m in enumerate((72, 79))])
    s["supplyPlane"] = filt(sweep(70, 60, 3.0, "saw"), "lp", 600) * np.sin(np.pi * np.linspace(0, 1, n_(3.0))) ** 2 * 0.7 + filt(noise(3.0), "bp", (200, 1200)) * np.sin(np.pi * np.linspace(0, 1, n_(3.0))) ** 2 * 0.4
    s["crateLand"] = mx(thud(110, 45, 0.3, 1.1), crunch(0.25, 200, 2500, 0.06, 0.7, 6))
    s["pickup"] = mx(bell(mtof(91), 0.22) * 0.55, place(blank(0.3), bell(mtof(98), 0.22) * 0.45, 0.04))
    s["healthPack"] = mx(*[place(blank(0.6), bell(mtof(m), 0.35) * 0.5, i * 0.07) for i, m in enumerate((77, 81, 84))], thud(90, 60, 0.15, 0.4))
    s["powerGun"] = mx(sweep(180, 1500, 0.5, "saw") * env(0.5, 0.05, 0.2) * 0.2, *[place(blank(0.8), brass(m, 0.35) * 0.4, 0.15 + i * 0.08) for i, m in enumerate((62, 66, 69, 74))])
    # ---- stings
    s["roundStart"] = verb(mx(airhorn(62, 0.5) * 0.6, place(blank(1.4), airhorn(62, 0.7) * 0.7, 0.6), *[place(blank(1.4), thud(110, 50, 0.15, 0.8), i * 0.15) for i in range(4)]), 1.0, 0.3)
    s["roundWin"] = verb(mx(fanfare([62, 66, 69, 74, 78], 0.1, 1.0, 0.0, 2.4), place(blank(2.4), thud(90, 40, 0.6, 1.0), 0.4)), 1.2, 0.3)
    s["roundLose"] = verb(mx(*[place(blank(2.0), brass(m, 0.5, 1500) * 0.5, i * 0.28) for i, m in enumerate((62, 58, 55))], place(blank(2.0), brass(50, 0.9, 1200) * 0.5, 0.84)), 1.0, 0.3)
    s["matchPoint"] = mx(*[place(blank(1.6), brass(m, 0.25, 2200) * 0.5, i * 0.18) for i, m in enumerate((60, 63, 60, 63, 67))], place(blank(1.6), thud(80, 40, 0.5, 0.9), 0.9))
    s["stageStart"] = verb(mx(thud(90, 30, 0.8, 1.5), crunch(0.5, 40, 4000, 0.12, 0.6, 6), brass(50, 1.1, 1400) * 0.7, brass(57, 1.1, 1400) * 0.5, sweep(220, 1700, 0.9, "saw") * adsr(0.9, 0.6, 0.2, 0.5, 0.2) * 0.12), 1.2, 0.3)
    s["stageClear"] = verb(mx(fanfare([62, 66, 69, 74, 78, 81], 0.13, 1.3, 0.0, 3.0), place(blank(3.0), thud(90, 40, 0.6, 1.0), 0.7)), 1.3, 0.3)
    s["streak2"] = mx(*[place(blank(0.5), zap(mtof(m), mtof(m), 0.1, "square", 4500) * 0.4, i * 0.08) for i, m in enumerate((76, 83))])
    s["streak3"] = mx(*[place(blank(0.6), zap(mtof(m), mtof(m), 0.1, "square", 4500) * 0.4, i * 0.08) for i, m in enumerate((76, 81, 88))], thud(160, 70, 0.12, 0.5))
    s["streak5"] = verb(mx(*[place(blank(1.0), brass(m, 0.3, 3000) * 0.5, i * 0.09) for i, m in enumerate((67, 71, 74, 79))], thud(110, 50, 0.3, 0.9)), 0.9, 0.25)
    s["streak10"] = verb(mx(fanfare([62, 67, 71, 74, 79, 83], 0.08, 0.9, 0.0, 2.0), crunch(0.6, 40, 4000, 0.15, 0.5, 8)), 1.2, 0.3)
    s["firstBlood"] = verb(mx(thud(70, 30, 0.6, 1.4), brass(45, 0.9, 1200) * 0.7, brass(52, 0.9, 1200) * 0.5, crunch(0.3, 60, 3000, 0.1, 0.6)), 1.2, 0.3)
    s["champIntro"] = verb(mx(*[place(blank(2.8), thud(70, 30, 0.5, 1.4), i * 0.42) for i in range(4)], place(blank(2.8), brass(38, 1.6, 800) * 0.9, 0.9), place(blank(2.8), brass(39, 1.6, 800) * 0.6, 0.9), place(blank(2.8), airhorn(50, 0.8) * 0.4, 1.7)), 1.5, 0.35)
    s["champDown"] = verb(mx(explosion(1.4, 30, 0.3, 92, 1.5, 20), place(blank(2.6), fanfare([67, 71, 74, 79, 83], 0.1, 1.0, 0.0, 2.0), 0.5)), 1.2, 0.3)
    s["countdown"] = mx(tone(1100, 0.12, "square") * env(0.12, 0.002, 0.06) * 0.4, tone(2200, 0.12) * env(0.12, 0.002, 0.05) * 0.2)
    s["go"] = mx(airhorn(67, 0.45) * 0.6, thud(120, 60, 0.2, 0.6))
    s["horn"] = mx(airhorn(62, 0.35), place(blank(1.4), airhorn(62, 0.35), 0.45), place(blank(1.4), airhorn(65, 0.6), 0.9))
    s["whistle"] = filt(tone(2900, 0.9) * (1 + 0.5 * np.sin(2 * np.pi * 28 * tt(0.9))), "bp", (2000, 4500)) * adsr(0.9, 0.01, 0.2, 0.8, 0.1) + filt(noise(0.9), "bp", (2500, 4000)) * adsr(0.9, 0.01, 0.2, 0.6, 0.1) * 0.3
    # ---- the crowd
    s["cheer"] = verb(mx(crowd(2.0, 1.0, 26, "ae", 0.15, 0.6), claps(2.0, 50, 0.6)), 1.2, 0.35)
    s["cheerBig"] = verb(mx(crowd(3.2, 1.0, 40, "ae", 0.2, 1.0, 1.1), claps(3.2, 120, 0.7), place(blank(3.2), airhorn(62, 0.4) * 0.25, 0.4)), 1.4, 0.35)
    s["aww"] = verb(crowd(1.8, 1.0, 26, "ou", 0.2, 0.6, 0.85), 1.2, 0.35)
    s["crowdRoar"] = verb(mx(crowd(2.6, 1.0, 34, "aeo", 0.6, 0.8, 0.95), filt(noise(2.6), "lp", 500) * adsr(2.6, 0.6, 1.0, 0.6, 0.8) * 0.5), 1.4, 0.35)
    s["clap"] = claps(2.0, 140, 1.0)
    # ---- menus
    s["tap"] = mx(tone(950, 0.05) * env(0.05, 0.001, 0.015) * 0.6, crunch(0.03, 2000, 8000, 0.006, 0.3))
    s["open"] = mx(sweep(420, 950, 0.14) * env(0.14, 0.005, 0.05) * 0.5, crunch(0.08, 1500, 6000, 0.02, 0.3))
    s["buy"] = mx(s["pickup"], place(blank(0.5), bell(mtof(98), 0.3) * 0.4, 0.1))
    s["upgrade"] = mx(*[place(blank(0.7), pluck(m, 0.3) * 0.5, i * 0.06) for i, m in enumerate((74, 78, 81, 86, 90))], place(blank(0.7), mx(thud(300, 150, 0.05, 0.4), crunch(0.05, 2000, 7000, 0.01, 0.4)), 0.0))
    s["equip"] = mx(crunch(0.08, 800, 5000, 0.02, 0.6), place(blank(0.35), crunch(0.06, 600, 3000, 0.015, 0.7), 0.1), thud(200, 100, 0.06, 0.3))
    # ---- ambience
    t = tt(4.0)
    s["ambCrowd"] = crowd(4.0, 0.6, 30, "aeou", 1.0, 1.0, 0.95)
    s["ambCity"] = mx(filt(noise(4.0), "lp", 400) * adsr(4.0, 1.0, 1, 1, 1.0) * 0.6, place(blank(4.0), airhorn(55, 0.3) * 0.15, 1.6), *[place(blank(4.0), filt(noise(1.2), "bp", (200, 1200)) * np.sin(np.pi * np.linspace(0, 1, n_(1.2))) ** 2 * 0.4, RNG.random() * 2.6) for _ in range(2)])
    s["ambWind"] = filt(noise(4.0), "bp", (200, 1200)) * (0.5 + 0.5 * np.sin(2 * np.pi * 0.25 * t)) * adsr(4.0, 1.0, 1, 1, 1.0)
    s["ambGulls"] = mx(*[place(blank(2.0), voice(900, 1300, 0.25, "e", 0.1, 0.1, 12, 0.04, 0.5), i * 0.35 + RNG.random() * 0.1) for i in range(4)])
    s["ambWaves"] = filt(noise(4.0), "lp", 700) * (0.25 + 0.75 * np.maximum(0, np.sin(2 * np.pi * 0.28 * t)) ** 2) * adsr(4.0, 0.8, 1, 1, 0.8)
    s["ambBirds"] = mx(*[place(blank(2.4), sweep(2400 + RNG.random() * 1500, 3200 + RNG.random() * 1500, 0.08) * env(0.08, 0.005, 0.03) * 0.4, RNG.random() * 2.2) for _ in range(12)])
    s["ambJungle"] = mx(*[place(blank(3.0), voice(700 + RNG.random() * 600, 900 + RNG.random() * 700, 0.15, "e", 0.2, 0.2, 18, 0.08, 0.4), RNG.random() * 2.7) for _ in range(6)], filt(noise(3.0), "bp", (1500, 4000)) * adsr(3.0, 0.6, 1, 1, 0.6) * 0.15)
    s["ambLava"] = mx(filt(noise(3.0), "lp", 150) * adsr(3.0, 0.5, 1, 1, 0.8) * 0.8, *[place(blank(3.0), sweep(200, 500, 0.08) * env(0.08, 0.005, 0.03) * 0.4, RNG.random() * 2.8) for _ in range(14)])
    s["ambDrip"] = verb(mx(*[place(blank(2.0), sweep(1800, 900, 0.05) * env(0.05, 0.001, 0.02) * 0.5, RNG.random() * 1.8) for _ in range(5)]), 0.9, 0.5)
    s["ambHum"] = (tone(58, 2.4, "saw") * 0.2 + tone(116, 2.4) * 0.2) * adsr(2.4, 0.6, 1, 1, 0.6) * (0.8 + 0.2 * np.sin(2 * np.pi * 0.7 * tt(2.4)))
    s["ambOwl"] = mx(place(blank(1.6), tone(380, 0.35) * adsr(0.35, 0.05, 0.1, 0.8, 0.1) * 0.5, 0.0), place(blank(1.6), tone(360, 0.5) * adsr(0.5, 0.05, 0.2, 0.8, 0.15) * 0.5, 0.6))
    s["ambIce"] = mx(*[place(blank(2.2), bell(1500 + RNG.random() * 2500, 0.3) * 0.25, RNG.random() * 2.0) for _ in range(5)], place(blank(2.2), sweep(160, 120, 0.8, "saw") * env(0.8, 0.1, 0.3) * 0.2, 0.6))
    s["ambDesert"] = mx(filt(noise(3.0), "bp", (400, 2500)) * (0.4 + 0.4 * np.sin(2 * np.pi * 0.4 * tt(3.0))) * adsr(3.0, 0.8, 1, 1, 0.8), place(blank(3.0), crunch(0.4, 3000, 9000, 0.3, 0.3, 30), 1.4))
    s["ambSpace"] = mx((tone(48, 3.0, "saw") * 0.12 + tone(96, 3.0) * 0.12) * adsr(3.0, 0.8, 1, 1, 0.8), *[place(blank(3.0), tone(1800 + i * 300, 0.06) * env(0.06, 0.002, 0.03) * 0.25, 0.5 + i * 0.7) for i in range(3)])
    s["ambGears"] = mx(*[place(blank(2.4), mx(crunch(0.03, 1500, 6000, 0.008, 0.5), bell(900, 0.04) * 0.1), i * 0.3) for i in range(8)], filt(noise(2.4), "lp", 300) * 0.25)
    s["ambChimes"] = mx(*[place(blank(2.6), bell(mtof(m), 1.2) * 0.3, i * 0.22 + RNG.random() * 0.05) for i, m in enumerate((86, 90, 93, 88, 95))])
    return s


if __name__ == "__main__":
    only = set(filter(None, os.environ.get("RIVALS_ONLY", "").split(",")))
    for k, y in S().items():
        if only and k not in only: continue
        write(k, y)
