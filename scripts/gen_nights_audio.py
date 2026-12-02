"""Emberwood Nights (built on Last Block Standing's sounds) sound effects, synthesised from scratch (numpy + scipy; no samples, all original): a voice for
every gun (blaster, SMG, shotgun with its pump, rifle, twin stingers, LMG, grenade launcher, arc caster, frost ray,
flamer, railgun, plasma cannon, minigun, rockets, the sun laser, the doom cannon), weapon swaps, grenade throws and
bounces, three sizes of explosion, fire, ice, lightning, a vortex and a turret; hits on flesh, headshots, armour and
cover, splats and gibs, nests being hit; the horde (three groans, a growl, the screamer, spitters, acid, leapers,
brutes and tanks roaring, boomers popping, claws, crawling); bosses (roar, slam, stomp, charge); the hero (hurts, a
heal, jump, landing, a dash, a slam, the ability ready chime, going down, back up, footsteps); pickups (coins, hearts,
power weapons, crates, the nuke, double damage, a shield); objectives (generators starting and roaring, nests popping,
beacons lit, survivors freed and safe, supplies grabbed, alarms, an objective lost, a zone captured); the flow of a
stage (wave horn and wave clear, phase and stage stings, elites and bosses arriving, ticks, go); menu sounds; and the
worlds' ambience (wind, rain, gulls, crickets, the city, a carnival organ, owls, desert wind, cracking ice, machines,
chimes, frogs, a siren, crows, lava, drips, an electric hum, radio chatter).
The music is composed live in the game (src/stand/music.ts).

usage: python scripts/gen_stand_audio.py [out-dir]          (default: public/audio/arcade)
  Files: sfx_nights_<name>.mp3 (mono). Needs ffmpeg on PATH or the imageio-ffmpeg package.
  NIGHTS_ONLY=a,b only writes those sounds.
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
    tmp = os.path.join(tempfile.gettempdir(), f"stand_{name}.wav")
    with wave.open(tmp, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    dst = os.path.join(OUT, f"sfx_nights_{name}.mp3")
    subprocess.run([ffmpeg(), "-y", "-hide_banner", "-loglevel", "error", "-i", tmp, "-codec:a", "libmp3lame", "-b:a", "96k", "-ac", "1", dst], check=True)
    os.remove(tmp)
    print("sfx", name, round(len(y) / SR, 2), "s", flush=True)


# ---------------------------------------------------------------- guns
def gun(body_lo, body_hi, dec, thump_f=(160, 50), thump_g=0.8, crack=0.6, tail=0.25, d=0.5, wet=0.18):
    y = crunch(d, body_lo, body_hi, dec, 1.0, grains=3)
    y = mx(y, filt(noise(0.012), "hp", 3000) * env(0.012, 0.0003, 0.004) * crack)
    y = mx(y, thud(thump_f[0], thump_f[1], min(d, 0.25), thump_g))
    y = mx(y, filt(noise(d), "lp", 900) * env(d, 0.01, tail) * 0.25)
    return verb(y, 0.5, wet)


def g_shotgun():
    y = gun(150, 3500, 0.09, (120, 40), 1.2, 0.9, 0.35, 0.7, 0.25)
    pump = mx(crunch(0.05, 800, 4000, 0.02, 0.5), place(blank(0.2), crunch(0.05, 600, 3000, 0.02, 0.5), 0.12))
    return place(np.concatenate([y, blank(0.4)]), pump, 0.38, 0.5)


def g_launcher(): return mx(thud(200, 70, 0.25, 1.0), crunch(0.25, 200, 1800, 0.05, 0.7), filt(noise(0.3), "lp", 600) * env(0.3, 0.01, 0.12) * 0.6)
def g_arc(): return mx(zap(1800, 300, 0.25, "square", 7000) * 0.5, crunch(0.3, 2000, 9000, 0.08, 0.8, 12), sweep(80, 60, 0.3, "saw") * env(0.3, 0.001, 0.1) * 0.3)
def g_frost(): return mx(filt(noise(0.35), "bp", (3000, 9000)) * adsr(0.35, 0.01, 0.1, 0.6, 0.15) * 0.7, bell(2200, 0.35) * 0.15, sweep(1200, 1600, 0.35) * env(0.35, 0.01, 0.15) * 0.2)
def g_flame(): return mx(filt(noise(0.4), "bp", (200, 2400)) * adsr(0.4, 0.02, 0.2, 0.7, 0.15), filt(noise(0.4), "lp", 300) * env(0.4, 0.02, 0.2) * 0.6, crunch(0.4, 1500, 6000, 0.2, 0.25, 10))
def g_rail():
    charge = sweep(300, 2400, 0.22, "saw") * np.linspace(0, 1, n_(0.22)) * 0.3
    shot = mx(crunch(0.6, 100, 6000, 0.12, 1.0), sweep(3000, 200, 0.5, "sine") * env(0.5, 0.001, 0.15) * 0.6, thud(140, 40, 0.4, 1.2))
    return verb(np.concatenate([filt(charge, "lp", 6000), shot]), 0.9, 0.3)
def g_plasma(): return mx(zap(900, 180, 0.3, "saw", 3500) * 0.7, sweep(400, 120, 0.3) * env(0.3, 0.002, 0.1) * 0.6, crunch(0.2, 1000, 5000, 0.04, 0.4))
def g_rocket(): return verb(mx(thud(150, 50, 0.3, 0.9), filt(noise(0.9), "bp", (300, 3000)) * adsr(0.9, 0.02, 0.3, 0.5, 0.4) * 0.8, crunch(0.1, 800, 5000, 0.03, 0.6)), 0.6, 0.2)
def g_laser(): return mx(sweep(1600, 1500, 0.3, "saw") * adsr(0.3, 0.005, 0.1, 0.6, 0.1) * 0.25, filt(noise(0.3), "bp", (4000, 10000)) * env(0.3, 0.005, 0.15) * 0.3, tone(3200, 0.3) * env(0.3, 0.005, 0.08) * 0.2)
def g_doom(): return verb(mx(thud(90, 25, 0.9, 1.5), crunch(1.0, 60, 2500, 0.3, 1.0, 10), sweep(800, 60, 0.8, "saw") * env(0.8, 0.002, 0.3) * 0.4), 1.2, 0.3)


# ---------------------------------------------------------------- explosions and elements
def explosion(d, lo, dec, sub, g_sub=1.2, grains=14):
    y = mx(crunch(d, 40, 5000, dec, 1.0, grains), thud(sub, 22, min(d, 0.9), g_sub), filt(noise(d), "lp", 220) * env(d, 0.01, dec * 1.8) * 0.9)
    return verb(y, 1.0 + d * 0.5, 0.3)


def ice(): return mx(*[place(blank(0.5), bell(2000 + RNG.random() * 3000, 0.25) * 0.3, RNG.random() * 0.25) for _ in range(6)], crunch(0.5, 2000, 9000, 0.1, 0.6, 20))
def shock(): return mx(crunch(0.45, 2500, 11000, 0.1, 0.9, 30), sweep(60, 45, 0.45, "saw") * env(0.45, 0.001, 0.2) * 0.4)
def vortex(): return mx(sweep(80, 600, 1.2, "saw") * adsr(1.2, 0.4, 0.4, 0.8, 0.3) * 0.25, filt(noise(1.2), "bp", (300, 1500)) * adsr(1.2, 0.5, 0.3, 0.8, 0.3) * 0.6)


# ---------------------------------------------------------------- voices (formant filtered)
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


# ---------------------------------------------------------------- the list
def S():
    s = {}
    s["pistol"] = gun(400, 5000, 0.04, (220, 80), 0.6, 0.7, 0.12, 0.35, 0.14)
    s["smg"] = gun(600, 6000, 0.03, (200, 90), 0.4, 0.6, 0.08, 0.22, 0.1)
    s["shotgun"] = g_shotgun()
    s["rifle"] = gun(300, 6500, 0.05, (180, 60), 0.7, 0.9, 0.18, 0.4, 0.16)
    s["twins"] = gun(800, 7000, 0.025, (240, 110), 0.3, 0.5, 0.06, 0.18, 0.08)
    s["lmg"] = gun(200, 4500, 0.06, (150, 45), 0.9, 0.7, 0.16, 0.38, 0.16)
    s["launcher"] = g_launcher()
    s["arc"] = g_arc()
    s["frost"] = g_frost()
    s["flame"] = g_flame()
    s["rail"] = g_rail()
    s["plasma"] = g_plasma()
    s["minigun"] = gun(500, 5500, 0.025, (200, 90), 0.4, 0.6, 0.06, 0.16, 0.08)
    s["rocket"] = g_rocket()
    s["laser"] = g_laser()
    s["doom"] = g_doom()
    s["swap"] = mx(crunch(0.06, 1500, 6000, 0.02, 0.6), place(blank(0.22), crunch(0.06, 900, 4000, 0.02, 0.7), 0.12))
    s["throw"] = mx(filt(noise(0.25), "bp", (500, 2500)) * env(0.25, 0.04, 0.08) * 0.6, crunch(0.04, 2000, 6000, 0.01, 0.4))
    s["bounce"] = mx(thud(400, 200, 0.08, 0.5), crunch(0.06, 1500, 5000, 0.015, 0.5))
    s["boom"] = explosion(0.9, 40, 0.18, 120, 1.2)
    s["boomBig"] = explosion(1.4, 30, 0.3, 90, 1.5, 22)
    s["boomHuge"] = explosion(2.2, 25, 0.5, 70, 1.8, 34)
    s["fire"] = mx(filt(noise(0.8), "bp", (150, 1800)) * adsr(0.8, 0.05, 0.3, 0.6, 0.3), crunch(0.8, 2000, 7000, 0.4, 0.3, 25))
    s["freeze"] = ice()
    s["shock"] = shock()
    s["vortex"] = vortex()
    s["turret"] = gun(700, 7000, 0.02, (300, 140), 0.25, 0.4, 0.05, 0.14, 0.06)
    s["hit"] = mx(crunch(0.1, 200, 2200, 0.025, 1.0), thud(140, 70, 0.08, 0.6))
    s["head"] = mx(crunch(0.15, 300, 3000, 0.03, 1.0, 4), thud(180, 60, 0.12, 0.8), bell(1800, 0.12) * 0.25)
    s["armor"] = mx(bell(1400, 0.25, 1.5) * 0.5, crunch(0.08, 2000, 8000, 0.02, 0.6))
    s["cover"] = mx(crunch(0.08, 1200, 7000, 0.015, 0.8), bell(3200, 0.08) * 0.15)
    s["splat"] = mx(filt(noise(0.25), "lp", 900) * env(0.25, 0.002, 0.06), *[place(blank(0.25), crunch(0.04, 200, 1500, 0.01, 0.6), RNG.random() * 0.12) for _ in range(5)])
    s["gib"] = mx(s["splat"] * 1.0, thud(120, 40, 0.3, 1.0), crunch(0.4, 150, 2000, 0.08, 0.6, 8))
    s["nestHit"] = mx(filt(noise(0.2), "lp", 600) * env(0.2, 0.002, 0.06), thud(90, 50, 0.15, 0.7), voice(80, 70, 0.2, "o", 0.5, 0.4, g=0.4))
    s["groanA"] = voice(110, 85, 1.1, "u", 0.35, 0.25, 3, 0.08)
    s["groanB"] = mx(voice(95, 120, 0.5, "a", 0.4, 0.3, 5, 0.1), place(blank(1.1), voice(120, 80, 0.6, "u", 0.4, 0.3, 4, 0.08), 0.45))
    s["groanC"] = voice(130, 70, 1.3, "o", 0.5, 0.35, 6, 0.12)
    s["growl"] = voice(70, 60, 0.8, "o", 0.9, 0.5, 9, 0.1)
    s["scream"] = voice(520, 380, 1.0, "i", 0.4, 0.4, 9, 0.08, 1.0)
    s["spit"] = mx(voice(200, 150, 0.15, "e", 0.2, 0.8), filt(noise(0.2), "bp", (800, 3000)) * env(0.2, 0.01, 0.05))
    s["acid"] = mx(*[place(blank(0.6), crunch(0.05, 1500, 6000, 0.02, 0.5), RNG.random() * 0.5) for _ in range(12)], filt(noise(0.6), "hp", 3000) * env(0.6, 0.02, 0.25) * 0.4)
    s["leap"] = voice(260, 140, 0.6, "a", 0.6, 0.4, 7, 0.1)
    s["brute"] = mx(voice(65, 50, 1.2, "a", 0.9, 0.5, 6, 0.08), thud(80, 40, 0.5, 0.5))
    s["tank"] = verb(mx(voice(50, 38, 1.6, "o", 1.0, 0.5, 5, 0.1), thud(60, 30, 0.8, 0.8)), 0.8, 0.25)
    s["pop"] = mx(explosion(0.7, 40, 0.12, 160, 0.9, 6), s["splat"] * 0.8)
    s["claw"] = mx(filt(noise(0.18), "bp", (1500, 6000)) * env(0.18, 0.03, 0.05), thud(200, 90, 0.1, 0.4))
    s["crawl"] = mx(*[place(blank(0.6), crunch(0.08, 300, 2000, 0.03, 0.5), i * 0.15 + RNG.random() * 0.04) for i in range(4)])
    s["bossRoar"] = verb(mx(voice(70, 45, 2.0, "a", 1.0, 0.5, 4, 0.12), voice(140, 90, 2.0, "o", 0.8, 0.3, 5, 0.1, 0.5), thud(50, 25, 1.2, 0.6)), 1.4, 0.35)
    s["bossSlam"] = explosion(1.2, 30, 0.25, 70, 1.8, 10)
    s["bossStep"] = mx(thud(70, 30, 0.4, 1.2), crunch(0.3, 60, 800, 0.08, 0.5))
    s["bossCharge"] = mx(voice(90, 140, 0.9, "a", 0.9, 0.5, 8, 0.1), filt(noise(0.9), "lp", 400) * adsr(0.9, 0.2, 0.3, 0.8, 0.2) * 0.6)
    s["hurt"] = mx(voice(260, 200, 0.25, "a", 0.2, 0.3, g=0.6), thud(160, 70, 0.12, 0.6))
    s["hurtBig"] = mx(voice(300, 180, 0.4, "a", 0.3, 0.3, g=0.8), thud(120, 40, 0.3, 1.0), crunch(0.2, 200, 2000, 0.05, 0.6))
    s["heal"] = mx(*[place(blank(0.7), bell(mtof(72 + k), 0.4) * 0.4, k * 0.06) for k in (0, 4, 7, 12, 16)])
    s["jump"] = mx(filt(noise(0.15), "bp", (600, 2500)) * env(0.15, 0.02, 0.05) * 0.5, sweep(200, 320, 0.12) * env(0.12, 0.005, 0.05) * 0.3)
    s["land"] = mx(thud(120, 50, 0.15, 0.8), crunch(0.1, 200, 1500, 0.03, 0.5))
    s["dash"] = mx(filt(noise(0.35), "bp", (400, 5000)) * adsr(0.35, 0.02, 0.1, 0.4, 0.15), sweep(900, 200, 0.3) * env(0.3, 0.005, 0.1) * 0.3)
    s["slam"] = explosion(1.0, 30, 0.2, 100, 1.6, 8)
    s["ready"] = mx(bell(mtof(84), 0.4) * 0.5, place(blank(0.5), bell(mtof(91), 0.4) * 0.5, 0.08))
    s["down"] = verb(mx(voice(220, 110, 0.9, "o", 0.3, 0.3, g=0.6), thud(90, 30, 0.8, 1.0), *[place(blank(1.4), brass(m, 0.5) * 0.4, 0.3 + i * 0.25) for i, m in enumerate((55, 52, 48))]), 1.0, 0.3)
    s["respawn"] = mx(*[place(blank(0.9), pluck(m, 0.4) * 0.5, i * 0.07) for i, m in enumerate((60, 64, 67, 72, 76))], sweep(300, 1200, 0.6) * env(0.6, 0.2, 0.2) * 0.15)
    s["step"] = mx(thud(110, 60, 0.06, 0.6), crunch(0.05, 300, 2500, 0.012, 0.4))
    s["coin"] = mx(bell(mtof(88), 0.25) * 0.6, place(blank(0.3), bell(mtof(93), 0.25) * 0.5, 0.05))
    s["heart"] = mx(*[place(blank(0.6), bell(mtof(m), 0.35) * 0.5, i * 0.07) for i, m in enumerate((76, 79, 84))], thud(90, 60, 0.15, 0.4))
    s["power"] = mx(sweep(200, 1600, 0.5, "saw") * env(0.5, 0.05, 0.2) * 0.2, *[place(blank(0.8), brass(m, 0.35) * 0.4, 0.15 + i * 0.08) for i, m in enumerate((60, 64, 67, 72))])
    s["crate"] = mx(crunch(0.25, 300, 3000, 0.06, 0.8, 5), thud(150, 70, 0.15, 0.6), place(blank(0.5), bell(mtof(84), 0.3) * 0.3, 0.12))
    s["nuke"] = mx(explosion(2.4, 20, 0.6, 60, 2.0, 30), sweep(2000, 100, 1.5) * env(1.5, 0.01, 0.5) * 0.2)
    s["x2"] = mx(*[place(blank(0.7), zap(mtof(m), mtof(m), 0.12, "square", 4000) * 0.4, i * 0.1) for i, m in enumerate((72, 79, 84, 91))])
    s["shield"] = mx(sweep(300, 900, 0.6, "tri") * adsr(0.6, 0.05, 0.2, 0.6, 0.2) * 0.4, filt(noise(0.6), "bp", (2000, 6000)) * adsr(0.6, 0.05, 0.2, 0.4, 0.2) * 0.3)
    s["genStart"] = mx(*[place(blank(1.4), mx(thud(80, 50, 0.12, 0.8), crunch(0.1, 200, 1800, 0.03, 0.6)), i * (0.22 - i * 0.02)) for i in range(7)], sweep(40, 90, 1.4, "saw") * adsr(1.4, 0.6, 0.3, 0.8, 0.2) * 0.3)
    s["genOn"] = mx(sweep(55, 60, 1.0, "saw") * adsr(1.0, 0.05, 0.3, 0.8, 0.3) * 0.4, filt(noise(1.0), "lp", 300) * adsr(1.0, 0.05, 0.3, 0.8, 0.3) * 0.4, *[place(blank(1.0), bell(mtof(m), 0.4) * 0.3, 0.1 + i * 0.1) for i, m in enumerate((67, 71, 74))])
    s["nestPop"] = mx(explosion(1.2, 30, 0.2, 90, 1.2, 10), voice(120, 50, 1.0, "o", 0.9, 0.5, g=0.6), s["splat"] * 1.2)
    s["beacon"] = mx(filt(noise(1.0), "bp", (400, 3000)) * adsr(1.0, 0.1, 0.3, 0.6, 0.3) * 0.5, *[place(blank(1.0), brass(m, 0.5) * 0.4, 0.1 + i * 0.12) for i, m in enumerate((62, 66, 69))])
    s["free"] = mx(crunch(0.15, 800, 5000, 0.04, 0.8), place(blank(0.8), voice(300, 380, 0.4, "a", 0.1, 0.2, g=0.4), 0.15))
    s["safe"] = mx(*[place(blank(0.9), bell(mtof(m), 0.5) * 0.45, i * 0.09) for i, m in enumerate((72, 76, 79, 84))])
    s["grab"] = mx(crunch(0.12, 400, 3000, 0.04, 0.7), place(blank(0.4), bell(mtof(79), 0.25) * 0.4, 0.06))
    s["alarm"] = mx(*[place(blank(1.0), zap(mtof(76), mtof(76), 0.2, "square", 3000) * 0.4, i * 0.25) for i in range(4)])
    s["objDown"] = mx(explosion(1.2, 30, 0.25, 90, 1.3, 12), *[place(blank(1.6), brass(m, 0.4) * 0.4, 0.4 + i * 0.25) for i, m in enumerate((60, 56, 53))])
    s["capture"] = mx(*[place(blank(0.9), brass(m, 0.45) * 0.45, i * 0.1) for i, m in enumerate((60, 67, 72))], sweep(400, 1200, 0.5) * env(0.5, 0.05, 0.2) * 0.15)
    s["waveHorn"] = verb(mx(brass(43, 1.6, 900) * 0.8, brass(50, 1.6, 900) * 0.5, filt(noise(1.6), "lp", 200) * adsr(1.6, 0.3, 0.4, 0.6, 0.4) * 0.5), 1.4, 0.35)
    s["waveClear"] = mx(*[place(blank(1.0), pluck(m, 0.5) * 0.6, i * 0.08) for i, m in enumerate((67, 71, 74, 79, 83))])
    s["phaseClear"] = verb(mx(*[place(blank(1.4), brass(m, 0.6) * 0.5, i * 0.13) for i, m in enumerate((60, 64, 67, 72))], place(blank(1.4), brass(76, 0.8) * 0.6, 0.55)), 0.9, 0.25)
    s["stageStart"] = verb(mx(thud(90, 30, 0.8, 1.5), crunch(0.5, 40, 4000, 0.12, 0.6, 6), brass(48, 1.1, 1400) * 0.7, brass(55, 1.1, 1400) * 0.5, sweep(200, 1600, 0.9, "saw") * adsr(0.9, 0.6, 0.2, 0.5, 0.2) * 0.12), 1.2, 0.3)
    s["stageClear"] = verb(mx(*[place(blank(2.4), brass(m, 0.5) * 0.5, i * 0.14) for i, m in enumerate((60, 64, 67, 72, 76))], place(blank(2.4), brass(79, 1.2) * 0.7, 0.8), place(blank(2.4), brass(72, 1.2) * 0.5, 0.8), place(blank(2.4), thud(90, 40, 0.6, 1.0), 0.8)), 1.2, 0.3)
    s["elite"] = mx(brass(49, 0.8, 1200) * 0.6, brass(50, 0.8, 1200) * 0.6, voice(90, 70, 0.8, "a", 0.8, 0.4, g=0.5))
    s["bossIntro"] = verb(mx(*[place(blank(2.6), thud(70, 30, 0.5, 1.4), i * 0.42) for i in range(4)], place(blank(2.6), brass(36, 1.6, 800) * 0.9, 0.9), place(blank(2.6), brass(37, 1.6, 800) * 0.6, 0.9)), 1.5, 0.35)
    s["tick"] = mx(tone(1500, 0.05) * env(0.05, 0.001, 0.02), crunch(0.03, 3000, 9000, 0.008, 0.3))
    s["go"] = mx(brass(67, 0.4, 3000) * 0.6, brass(74, 0.4, 3000) * 0.5, thud(120, 60, 0.2, 0.6))
    s["tap"] = mx(tone(900, 0.05) * env(0.05, 0.001, 0.015) * 0.6, crunch(0.03, 2000, 8000, 0.006, 0.3))
    s["open"] = mx(sweep(400, 900, 0.14) * env(0.14, 0.005, 0.05) * 0.5, crunch(0.08, 1500, 6000, 0.02, 0.3))
    s["buy"] = mx(s["coin"], place(blank(0.5), bell(mtof(96), 0.3) * 0.4, 0.1))
    s["upgrade"] = mx(*[place(blank(0.7), pluck(m, 0.3) * 0.5, i * 0.06) for i, m in enumerate((72, 76, 79, 84, 88))])
    s["equip"] = mx(crunch(0.08, 800, 5000, 0.02, 0.6), place(blank(0.35), crunch(0.06, 600, 3000, 0.015, 0.7), 0.1), thud(200, 100, 0.06, 0.3))
    # ambience
    t = tt(4.0)
    s["wind"] = filt(noise(4.0), "bp", (200, 1200)) * (0.5 + 0.5 * np.sin(2 * np.pi * 0.25 * t)) * adsr(4.0, 1.0, 1, 1, 1.0)
    s["rain"] = mx(filt(noise(3.0), "hp", 1500) * adsr(3.0, 0.5, 1, 1, 0.8) * 0.4, *[place(blank(3.0), crunch(0.02, 2000, 9000, 0.005, 0.5), RNG.random() * 2.9) for _ in range(60)])
    s["gulls"] = mx(*[place(blank(2.0), voice(900, 1300, 0.25, "e", 0.1, 0.1, 12, 0.04, 0.5), i * 0.35 + RNG.random() * 0.1) for i in range(4)])
    s["crickets"] = mx(*[place(blank(2.0), tone(4300, 0.05) * env(0.05, 0.002, 0.02) * (0.5 + 0.5 * np.sin(2 * np.pi * 60 * tt(0.05))), i * 0.11) for i in range(16)])
    s["city"] = mx(filt(noise(3.0), "lp", 250) * adsr(3.0, 0.8, 1, 1, 0.8) * 0.6, place(blank(3.0), brass(57, 0.5, 1600) * 0.3, 1.2), place(blank(3.0), brass(60, 0.4, 1600) * 0.25, 1.8))
    s["organ"] = mx(*[place(blank(2.6), (tone(mtof(m), 0.28, "square") * 0.3 + tone(mtof(m + 12), 0.28) * 0.3) * adsr(0.28, 0.01, 0.1, 0.7, 0.05), i * 0.3) for i, m in enumerate((72, 76, 79, 76, 74, 71, 72, 67))])
    s["owl"] = mx(place(blank(1.6), tone(380, 0.35) * adsr(0.35, 0.05, 0.1, 0.8, 0.1) * 0.5, 0.0), place(blank(1.6), tone(360, 0.5) * adsr(0.5, 0.05, 0.2, 0.8, 0.15) * 0.5, 0.6))
    s["desert"] = mx(filt(noise(3.0), "bp", (400, 2500)) * (0.4 + 0.4 * np.sin(2 * np.pi * 0.4 * tt(3.0))) * adsr(3.0, 0.8, 1, 1, 0.8), place(blank(3.0), crunch(0.4, 3000, 9000, 0.3, 0.3, 30), 1.4))
    s["ice"] = mx(*[place(blank(2.2), bell(1500 + RNG.random() * 2500, 0.3) * 0.25, RNG.random() * 2.0) for _ in range(5)], place(blank(2.2), sweep(160, 120, 0.8, "saw") * env(0.8, 0.1, 0.3) * 0.2, 0.6))
    s["machines"] = mx(*[place(blank(2.4), mx(bell(300 + i * 40, 0.3, 2) * 0.3, thud(100, 60, 0.1, 0.4)), i * 0.5) for i in range(5)], filt(noise(2.4), "lp", 200) * 0.3)
    s["chimes"] = mx(*[place(blank(2.6), bell(mtof(m), 1.2) * 0.3, i * 0.22 + RNG.random() * 0.05) for i, m in enumerate((84, 88, 91, 86, 93))])
    s["frogs"] = mx(*[place(blank(2.0), voice(140, 120, 0.12, "o", 0.6, 0.1, 20, 0.2, 0.6), i * 0.3 + RNG.random() * 0.05) for i in range(5)])
    s["siren"] = filt(sweep(600, 900, 1.2, "saw") * 0.5 + np.concatenate([sweep(900, 600, 1.2, "saw")]) * 0.0, "lp", 2400) * adsr(1.2, 0.2, 0.3, 0.7, 0.3) * 0.6
    s["crows"] = mx(*[place(blank(1.8), voice(500, 420, 0.22, "a", 0.8, 0.5, 30, 0.1, 0.6), i * 0.4) for i in range(3)])
    s["lava"] = mx(filt(noise(3.0), "lp", 150) * adsr(3.0, 0.5, 1, 1, 0.8) * 0.8, *[place(blank(3.0), sweep(200, 500, 0.08) * env(0.08, 0.005, 0.03) * 0.4, RNG.random() * 2.8) for _ in range(14)])
    s["drip"] = verb(mx(*[place(blank(2.0), sweep(1800, 900, 0.05) * env(0.05, 0.001, 0.02) * 0.5, RNG.random() * 1.8) for _ in range(5)]), 0.9, 0.5)
    s["hum"] = (tone(60, 2.4, "saw") * 0.2 + tone(120, 2.4) * 0.2) * adsr(2.4, 0.6, 1, 1, 0.6) * (0.8 + 0.2 * np.sin(2 * np.pi * 0.7 * tt(2.4)))
    # ---- Emberwood Nights: the fire, the axe, the trees, day and night, the rides
    s["fireCrackle"] = mx(*[place(blank(1.4), crunch(0.03, 1500, 8000, 0.008, 0.5 + RNG.random() * 0.4), RNG.random() * 1.3) for _ in range(14)], filt(noise(1.4), "lp", 400) * adsr(1.4, 0.2, 0.5, 0.6, 0.4) * 0.25)
    s["fireFeed"] = verb(mx(filt(noise(1.0), "bp", (200, 2400)) * adsr(1.0, 0.05, 0.3, 0.6, 0.4) * 0.8, thud(120, 60, 0.3, 0.6), *[place(blank(1.0), crunch(0.03, 2000, 9000, 0.008, 0.6), 0.1 + RNG.random() * 0.8) for _ in range(10)]), 0.5, 0.2)
    s["fireHit"] = mx(filt(noise(0.4), "bp", (600, 4000)) * env(0.4, 0.005, 0.12) * 0.8, *[place(blank(0.4), crunch(0.03, 2500, 9000, 0.008, 0.5), RNG.random() * 0.3) for _ in range(5)])
    s["fireLow"] = mx(sweep(330, 220, 0.5, "tri") * env(0.5, 0.01, 0.25) * 0.4, place(blank(0.9), sweep(330, 220, 0.5, "tri") * env(0.5, 0.01, 0.25) * 0.35, 0.35))
    s["fireOut"] = verb(mx(filt(noise(1.6), "hp", 2500) * adsr(1.6, 0.02, 0.6, 0.3, 0.8) * 0.8, sweep(400, 80, 1.4, "saw") * env(1.4, 0.01, 0.5) * 0.25, thud(90, 40, 0.8, 0.6)), 1.0, 0.3)
    s["fireRoar"] = mx(filt(noise(1.6), "lp", 700) * adsr(1.6, 0.2, 0.5, 0.8, 0.5) * 0.9, filt(noise(1.6), "bp", (800, 3000)) * adsr(1.6, 0.3, 0.5, 0.5, 0.5) * 0.3)
    s["chop"] = mx(crunch(0.12, 300, 2600, 0.03, 1.0), thud(220, 110, 0.12, 0.9), bell(700, 0.15, 0.6) * 0.12)
    s["treeFall"] = verb(mx(*[place(blank(2.2), crunch(0.05, 300, 2400, 0.02, 0.6 + 0.1 * i), i * 0.11 + RNG.random() * 0.04) for i in range(9)], place(blank(2.2), filt(noise(1.0), "bp", (300, 3000)) * adsr(1.0, 0.3, 0.3, 0.6, 0.3) * 0.6, 1.0)), 0.8, 0.25)
    s["crash"] = mx(thud(120, 40, 0.6, 1.4), crunch(0.5, 150, 2500, 0.15, 0.9, 20), filt(noise(0.8), "lp", 900) * env(0.8, 0.01, 0.3) * 0.6)
    s["logPick"] = mx(thud(260, 140, 0.1, 0.8), crunch(0.06, 400, 2400, 0.02, 0.5))
    s["nightfall"] = verb(mx(sweep(110, 82, 2.6, "saw") * adsr(2.6, 0.6, 1.0, 0.6, 1.0) * 0.18, *[place(blank(3.0), bell(mtof(m), 1.6, 0.5) * 0.22, i * 0.35) for i, m in enumerate((69, 64, 60, 57))], place(blank(3.0), voice(420, 380, 1.2, "u", 0.1, 0.15, 4, 0.04, 0.35), 1.2)), 1.6, 0.4)
    s["dawn"] = verb(mx(*[place(blank(3.0), bell(mtof(m), 1.4) * 0.25, i * 0.22) for i, m in enumerate((72, 76, 79, 84, 88))], *[place(blank(3.0), sweep(2600 + RNG.random() * 1200, 3400 + RNG.random() * 1200, 0.09) * env(0.09, 0.005, 0.04) * 0.25, 1.1 + RNG.random() * 1.6) for _ in range(10)]), 1.2, 0.35)
    s["engine"] = mx(sweep(55, 130, 1.0, "saw") * adsr(1.0, 0.05, 0.3, 0.8, 0.3) * 0.4 * (0.8 + 0.2 * np.sign(np.sin(2 * np.pi * 30 * tt(1.0)))), filt(noise(1.0), "lp", 600) * adsr(1.0, 0.05, 0.3, 0.6, 0.3) * 0.3)
    s["rev"] = mx(sweep(70, 260, 0.9, "saw") * adsr(0.9, 0.02, 0.4, 0.7, 0.3) * 0.45 * (0.75 + 0.25 * np.sign(np.sin(2 * np.pi * 40 * tt(0.9)))), filt(noise(0.9), "bp", (300, 1500)) * env(0.9, 0.02, 0.4) * 0.3)
    s["skid"] = filt(noise(0.6), "bp", (1500, 4500)) * adsr(0.6, 0.02, 0.2, 0.6, 0.2) * (0.7 + 0.3 * np.sin(2 * np.pi * 70 * tt(0.6))) * 0.7
    s["carBoom"] = verb(mx(explosion(1.6, 1800, 0.5, 90, 1.6, 26), place(blank(2.2), crunch(0.8, 300, 4000, 0.3, 0.7, 30), 0.15), *[place(blank(2.2), bell(1800 + RNG.random() * 2500, 0.2, 1.5) * 0.12, 0.2 + RNG.random() * 1.2) for _ in range(6)]), 1.4, 0.3)
    s["horn"] = mx(tone(311, 0.7, "saw") * adsr(0.7, 0.02, 0.1, 0.8, 0.1) * 0.25, tone(392, 0.7, "saw") * adsr(0.7, 0.02, 0.1, 0.8, 0.1) * 0.2) * 1.0
    s["ride"] = mx(thud(180, 90, 0.12, 0.7), crunch(0.08, 800, 4000, 0.02, 0.4))
    s["howl"] = verb(mx(voice(380, 620, 0.6, "u", 0.15, 0.2, 5, 0.03, 0.6), place(blank(2.2), voice(620, 420, 1.4, "u", 0.15, 0.2, 5, 0.04, 0.6), 0.55)), 1.6, 0.45)
    s["cubFree"] = mx(voice(600, 900, 0.25, "i", 0.1, 0.1, 6, 0.05, 0.6), place(blank(0.6), bell(mtof(84), 0.4) * 0.3, 0.1))
    s["cubSafe"] = verb(mx(*[place(blank(1.0), bell(mtof(m), 0.6) * 0.3, i * 0.1) for i, m in enumerate((79, 84, 88))], place(blank(1.0), voice(700, 1000, 0.3, "i", 0.1, 0.1, 6, 0.05, 0.5), 0.2)), 0.6, 0.25)
    s["radio"] = mx(filt(noise(1.6), "bp", (1200, 4000)) * adsr(1.6, 0.05, 1, 1, 0.1) * 0.25, *[place(blank(1.6), zap(mtof(84), mtof(84), 0.1, "square", 3000) * 0.3, 0.3 + i * 0.25) for i in range(3)])
    return s


if __name__ == "__main__":
    only = set(filter(None, os.environ.get("NIGHTS_ONLY", "").split(",")))
    for k, y in S().items():
        if only and k not in only: continue
        write(k, y)
