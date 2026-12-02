"""Moonblade Ninja sound effects, synthesised from scratch (numpy + scipy; no samples, all original): the ninja's feet,
jumps and the double-jump's chime, wall slides and wall kicks, dashes, three katana cuts (a thin swish, a rising whip,
a heavy thrust), air and down-stab cuts, hits, heavy hits, kills, clangs off shields and the ring of a parried shot,
shuriken throws and hits, hurts, the fall, respawn, hearts, coins, moon orbs, scrolls (a koto run), moon coins, cages
breaking and a villager's thanks, spirit lanterns catching, checkpoint bells, the Moon Gate opening (gong, choir-ish
pad, koto) and staying sealed, the stage start (taiko and a shakuhachi breath), the stage-cleared fanfare, the six
special moves, every foe's voice and weapon (yari, bows, teppo, bombs, crows, hounds, spiders, lantern ghosts), the
alarm bell, bosses (taiko entrance, roars, dashes, leaps, fans, calls, spikes, beams, vanishing, gales, bubbles, the
fall), traps, menu sounds and each land's ambience.

usage: python scripts/gen_moon_audio.py [out-dir]          (default: public/audio/arcade)
  Files: sfx_moon_<name>.mp3 (mono). Needs ffmpeg on PATH or the imageio-ffmpeg package. MOON_ONLY=a,b writes those.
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


def n_(d): return max(1, int(round(d * SR)))
def tt(d): return np.arange(n_(d)) / SR
def noise(d): return RNG.standard_normal(n_(d))
def mtof(m): return 440.0 * 2 ** ((m - 69) / 12)
def env(d, a=0.005, dec=0.2):
    t = tt(d)
    return np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a) / max(dec, 1e-4))
def adsr(d, a, dcy, s, r):
    t = tt(d)
    e = np.where(t < a, t / max(a, 1e-4), s + (1 - s) * np.exp(-(t - a) / max(dcy, 1e-4)))
    return e * np.clip((d - t) / max(r, 1e-4), 0, 1)
def sweep(f0, f1, d, kind="sine"):
    t = tt(d); f = f0 * (f1 / f0) ** (t / d); ph = 2 * np.pi * np.cumsum(f) / SR
    if kind == "saw": return 2 * ((ph / (2 * np.pi)) % 1) - 1
    if kind == "square": return np.sign(np.sin(ph))
    if kind == "tri": return 2 * np.abs(2 * ((ph / (2 * np.pi)) % 1) - 1) - 1
    return np.sin(ph)
def tone(f, d, kind="sine"): return sweep(f, f * 1.0001, d, kind)
def filt(y, kind, f, order=2):
    if kind == "bp":
        lo, hi = f; sos = butter(order, [max(20, lo), min(SR / 2 - 100, hi)], btype="band", fs=SR, output="sos")
    else:
        sos = butter(order, min(SR / 2 - 100, max(20, f)), btype="low" if kind == "lp" else "high", fs=SR, output="sos")
    return sosfilt(sos, y)
def place(y, x, at, g=1.0):
    o = int(at * SR)
    if o >= len(y): return y
    k = min(len(x), len(y) - o); y[o:o + k] += x[:k] * g; return y
def blank(d): return np.zeros(n_(d))
def mx(*a):
    y = np.zeros(max(len(x) for x in a))
    for x in a: y[: len(x)] += x
    return y
def verb(y, size=0.8, wet=0.25):
    ir = noise(size) * np.exp(-tt(size) / (size * 0.28)); ir = filt(ir, "lp", 6000); ir /= np.sqrt(np.sum(ir ** 2)) + 1e-9
    w = fftconvolve(y, ir)[: len(y) + n_(size)]; dry = np.concatenate([y, np.zeros(len(w) - len(y))])
    return dry * (1 - wet) + w * wet
def bell(f, d, bright=1.0):
    t = tt(d); parts = [(1, 1, d * 0.6), (2.76, 0.5 * bright, d * 0.25), (5.4, 0.3 * bright, d * 0.12), (8.9, 0.15 * bright, d * 0.06)]
    return sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / dec) for r, a, dec in parts)
def koto(m, d=0.7, bright=5000):
    f = mtof(m); t = tt(d)
    y = sum((0.55 ** k) * np.sin(2 * np.pi * f * (k + 1) * t + k) for k in range(8)) * np.exp(-t / (d * 0.28))
    y += 0.25 * np.sin(2 * np.pi * f * 2.01 * t) * np.exp(-t / 0.05)
    return filt(y, "lp", bright)
def flute(m, d, breath=0.25, vib=5.5):
    f = mtof(m); t = tt(d)
    ph = 2 * np.pi * np.cumsum(f * (1 + 0.012 * np.sin(2 * np.pi * vib * t) * np.minimum(1, t / 0.3))) / SR
    y = np.sin(ph) + 0.18 * np.sin(2 * ph) + breath * filt(noise(d), "bp", (f * 0.8, f * 3))
    return y * adsr(d, 0.08, 0.3, 0.75, 0.2)
def taiko(f=70, d=0.6, g=1.0):
    return (sweep(f * 1.6, f, d) * env(d, 0.002, d * 0.32) + filt(noise(d), "bp", (80, 900)) * env(d, 0.001, 0.05) * 0.6) * g
def gong(f=90, d=3.0):
    t = tt(d); parts = [(1, 1), (1.47, 0.6), (2.09, 0.45), (2.56, 0.3), (3.17, 0.22), (4.1, 0.12)]
    y = sum(a * np.sin(2 * np.pi * f * r * t + r) * np.exp(-t / (d * (0.5 / r ** 0.5))) for r, a in parts)
    return y * np.minimum(1, t / 0.01) * (1 + 0.15 * np.sin(2 * np.pi * 3.5 * t))
def thud(f0=110, f1=40, d=0.3, g=1.0): return sweep(f0, f1, d) * env(d, 0.002, d * 0.35) * g
def whoosh(d, lo, hi, g=1.0, up=True):
    y = noise(d); n = 8; out = np.zeros_like(y); seg = len(y) // n
    for i in range(n):
        k = i / (n - 1); f = lo + (hi - lo) * (k if up else 1 - k)
        out[i * seg:(i + 1) * seg] = filt(y, "bp", (f * 0.6, f * 1.6))[i * seg:(i + 1) * seg]
    return out * np.sin(np.pi * np.linspace(0, 1, len(out))) ** 1.5 * g
def crunch(d, lo, hi, dec, g=1.0): return filt(noise(d), "bp", (lo, hi)) * env(d, 0.001, dec) * g
def blade(d=0.18, f0=2200, f1=6200, g=1.0):
    return mx(whoosh(d, f0, f1, g), filt(noise(d), "hp", 5000) * env(d, 0.01, d * 0.4) * 0.25 * g)
def ring(f=3200, d=0.5, g=1.0): return bell(f, d, 1.4) * g
def explosion(d=1.0, g=1.0):
    return mx(thud(90, 30, d * 0.6, 1.4 * g), filt(noise(d), "lp", 1400) * env(d, 0.003, d * 0.35) * g, filt(noise(d), "bp", (1500, 6000)) * env(d, 0.001, 0.08) * 0.4 * g)
def voice(f0, f1, d, vowel="a", g=1.0, grit=0.0):
    src = sweep(f0, f1, d, "saw") + grit * noise(d) * 0.4
    F = {"a": (800, 1200), "o": (450, 800), "e": (500, 1800), "u": (325, 700), "i": (300, 2300)}[vowel]
    y = filt(src, "bp", (F[0] * 0.7, F[0] * 1.3)) + 0.6 * filt(src, "bp", (F[1] * 0.8, F[1] * 1.2))
    return y * adsr(d, 0.02, 0.1, 0.7, 0.08) * g
def fanfare(notes, step, d, g=1.0):
    y = blank(step * len(notes) + d)
    for i, m in enumerate(notes): place(y, koto(m, d) * g, i * step)
    return y


def S():
    s = {}
    # ---- menus
    s["tap"] = mx(tone(1300, 0.05) * env(0.05, 0.001, 0.015) * 0.5, crunch(0.03, 2500, 8000, 0.006, 0.3))
    s["open"] = mx(koto(81, 0.25) * 0.5, whoosh(0.15, 800, 3000, 0.3))
    s["buy"] = mx(*[place(blank(0.6), koto(m, 0.4) * 0.5, i * 0.06) for i, m in enumerate((76, 81, 88))])
    s["upgrade"] = mx(*[place(blank(0.8), koto(m, 0.4) * 0.5, i * 0.05) for i, m in enumerate((69, 74, 76, 81, 86))], place(blank(0.8), ring(2600, 0.5, 0.25), 0.25))
    s["equip"] = mx(blade(0.14, 2500, 7000, 0.6), place(blank(0.4), ring(3600, 0.3, 0.3), 0.05))
    # ---- the ninja
    s["step"] = crunch(0.05, 300, 2500, 0.012, 0.6)
    s["jump"] = mx(whoosh(0.16, 500, 1800, 0.6), crunch(0.04, 400, 2500, 0.01, 0.3))
    s["djump"] = mx(whoosh(0.22, 900, 4000, 0.6), koto(88, 0.3) * 0.35)
    s["land"] = mx(thud(160, 70, 0.08, 0.5), crunch(0.07, 300, 2200, 0.02, 0.5))
    s["wallslide"] = crunch(0.3, 1500, 5000, 0.12, 0.4)
    s["walljump"] = mx(crunch(0.05, 600, 3000, 0.01, 0.6), whoosh(0.16, 800, 2500, 0.5))
    s["dash"] = mx(whoosh(0.24, 600, 5000, 0.9), filt(noise(0.24), "hp", 3000) * env(0.24, 0.01, 0.08) * 0.2)
    s["slash1"] = blade(0.16, 2000, 6500, 0.9)
    s["slash2"] = blade(0.18, 1500, 7500, 0.9)
    s["slash3"] = mx(blade(0.24, 1200, 6000, 1.0), thud(220, 90, 0.12, 0.4), place(blank(0.5), ring(2900, 0.35, 0.18), 0.04))
    s["airslash"] = blade(0.18, 1800, 6000, 0.85)
    s["dstab"] = mx(whoosh(0.2, 4000, 900, 0.8, up=False), thud(180, 70, 0.1, 0.3))
    s["hit"] = mx(crunch(0.09, 800, 5000, 0.025, 0.8), thud(220, 110, 0.07, 0.5))
    s["hitHeavy"] = mx(crunch(0.14, 400, 4000, 0.04, 1.0), thud(140, 50, 0.18, 0.9))
    s["kill"] = mx(crunch(0.12, 600, 6000, 0.03, 0.7), ring(2400, 0.35, 0.25), place(blank(0.5), filt(noise(0.3), "lp", 900) * env(0.3, 0.02, 0.1) * 0.4, 0.04))
    s["clank"] = mx(ring(1900, 0.35, 0.5), ring(2600, 0.25, 0.3), crunch(0.04, 2000, 9000, 0.008, 0.6))
    s["parry"] = mx(ring(3300, 0.6, 0.7), ring(4400, 0.4, 0.4), crunch(0.05, 3000, 10000, 0.01, 0.5))
    s["throw"] = mx(whoosh(0.18, 2500, 7000, 0.6), tone(2600, 0.12) * env(0.12, 0.002, 0.04) * 0.08)
    s["starHit"] = mx(crunch(0.05, 2000, 8000, 0.01, 0.6), ring(3800, 0.15, 0.2))
    s["hurt"] = mx(voice(330, 200, 0.18, "a", 0.5, 0.4), thud(160, 70, 0.12, 0.6))
    s["down"] = verb(mx(voice(300, 150, 0.5, "o", 0.5, 0.3), place(blank(1.2), gong(70, 1.0) * 0.4, 0.3)), 1.2, 0.3)
    s["respawn"] = verb(mx(*[place(blank(0.9), koto(m, 0.5) * 0.45, i * 0.07) for i, m in enumerate((69, 76, 81, 88))], whoosh(0.5, 400, 3000, 0.3)), 0.9, 0.3)
    s["heal"] = mx(*[place(blank(0.6), bell(mtof(m), 0.4) * 0.3, i * 0.06) for i, m in enumerate((84, 88, 91))])
    s["coin"] = mx(tone(1900, 0.06, "square") * env(0.06, 0.001, 0.03) * 0.15, place(blank(0.25), bell(2850, 0.2) * 0.35, 0.04))
    s["orb"] = mx(sweep(700, 1800, 0.15) * env(0.15, 0.005, 0.07) * 0.4, bell(2200, 0.25) * 0.2)
    s["scroll"] = verb(fanfare([69, 72, 76, 81, 84], 0.06, 0.7, 0.55), 1.0, 0.3)
    s["mooncoin"] = verb(mx(bell(1760, 0.8) * 0.4, place(blank(1.0), bell(2640, 0.7) * 0.3, 0.08), whoosh(0.3, 2000, 7000, 0.2)), 1.0, 0.3)
    s["heart"] = mx(*[place(blank(0.5), koto(m, 0.35) * 0.5, i * 0.07) for i, m in enumerate((76, 80, 83))])
    s["starsPick"] = mx(ring(3400, 0.2, 0.35), place(blank(0.4), ring(4200, 0.2, 0.3), 0.06), crunch(0.04, 2000, 8000, 0.01, 0.3))
    s["cage"] = mx(crunch(0.35, 200, 3000, 0.12, 1.0), thud(120, 50, 0.25, 0.8), *[place(blank(0.6), crunch(0.05, 600, 4000, 0.015, 0.6), RNG.random() * 0.4) for _ in range(5)])
    s["thanks"] = mx(voice(420, 560, 0.18, "a", 0.4), place(blank(0.6), voice(560, 480, 0.22, "i", 0.4), 0.2))
    s["lanternLit"] = verb(mx(whoosh(0.4, 300, 1500, 0.6), filt(noise(0.6), "bp", (300, 1500)) * adsr(0.6, 0.1, 0.2, 0.4, 0.3) * 0.25, place(blank(1.0), bell(mtof(81), 0.7) * 0.3, 0.15)), 1.0, 0.3)
    s["checkpoint"] = verb(mx(bell(mtof(69), 1.6) * 0.55, place(blank(2.0), bell(mtof(76), 1.3) * 0.35, 0.18), whoosh(0.4, 500, 2500, 0.2)), 1.4, 0.35)
    s["gateOpen"] = verb(mx(gong(80, 3.2) * 0.8, place(blank(3.4), fanfare([57, 64, 69, 72, 76, 81], 0.09, 1.0, 0.5), 0.3), filt(noise(3.2), "lp", 800) * adsr(3.2, 0.8, 1.0, 0.5, 1.0) * 0.2), 1.6, 0.35)
    s["gateSealed"] = mx(thud(80, 50, 0.5, 0.9), crunch(0.3, 100, 900, 0.12, 0.6), tone(110, 0.5, "saw") * env(0.5, 0.01, 0.2) * 0.12)
    s["stageStart"] = verb(mx(taiko(60, 0.7, 1.2), place(blank(2.4), taiko(60, 0.7, 1.0), 0.32), place(blank(2.4), taiko(80, 0.6, 1.0), 0.48), place(blank(2.4), flute(69, 1.2, 0.35) * 0.45, 0.7), place(blank(2.4), flute(76, 0.6, 0.3) * 0.4, 1.4)), 1.4, 0.3)
    s["stageClear"] = verb(mx(taiko(70, 0.5, 1.0), place(blank(3.0), fanfare([69, 72, 76, 81, 84, 88], 0.07, 1.0, 0.6), 0.15), place(blank(3.0), gong(110, 2.2) * 0.4, 0.6)), 1.4, 0.3)
    s["nextStage"] = verb(mx(taiko(64, 0.6, 1.0), place(blank(2.0), taiko(80, 0.5, 0.9), 0.2), place(blank(2.0), flute(81, 0.9, 0.3) * 0.4, 0.35)), 1.2, 0.3)
    s["missionDone"] = verb(mx(*[place(blank(2.2), koto(m, 0.9) * 0.55, i * 0.08) for i, m in enumerate((69, 76, 81, 84, 88, 93))], place(blank(2.2), bell(mtof(93), 1.2) * 0.3, 0.5)), 1.3, 0.3)
    s["spring"] = mx(sweep(200, 900, 0.22) * env(0.22, 0.005, 0.1) * 0.6, crunch(0.05, 300, 2000, 0.01, 0.4))
    s["hook"] = mx(ring(1600, 0.25, 0.4), crunch(0.05, 1000, 5000, 0.01, 0.5))
    s["swing"] = whoosh(0.35, 400, 2500, 0.7)
    s["crumble"] = mx(crunch(0.4, 150, 2500, 0.15, 0.8), *[place(blank(0.6), crunch(0.04, 400, 3000, 0.01, 0.5), RNG.random() * 0.45) for _ in range(6)])
    s["splash"] = mx(filt(noise(0.6), "bp", (300, 4000)) * env(0.6, 0.005, 0.18), thud(200, 80, 0.15, 0.4))
    s["fall"] = mx(whoosh(0.6, 2000, 300, 0.6, up=False), place(blank(0.8), thud(120, 50, 0.2, 0.7), 0.55))
    # ---- special moves
    s["crescent"] = verb(mx(whoosh(0.7, 500, 6000, 1.0), sweep(300, 1200, 0.6, "saw") * env(0.6, 0.02, 0.25) * 0.15, place(blank(1.0), ring(2200, 0.6, 0.35), 0.1)), 1.2, 0.3)
    s["whirl"] = mx(*[place(blank(1.0), blade(0.12, 2000, 6000, 0.7), i * 0.1) for i in range(8)])
    s["quake"] = verb(mx(thud(80, 30, 0.9, 1.6), filt(noise(1.0), "lp", 600) * env(1.0, 0.005, 0.4) * 0.9, crunch(0.6, 200, 3000, 0.25, 0.6)), 1.2, 0.3)
    s["inferno"] = mx(whoosh(0.6, 300, 4000, 0.9), filt(noise(0.8), "bp", (200, 2500)) * adsr(0.8, 0.02, 0.3, 0.5, 0.3) * 0.6, thud(140, 60, 0.3, 0.6))
    s["frost"] = verb(mx(*[place(blank(0.8), ring(3000 + i * 400, 0.3, 0.25), i * 0.04) for i in range(6)], whoosh(0.4, 3000, 8000, 0.5)), 0.9, 0.3)
    s["clone"] = verb(mx(sweep(200, 800, 0.4, "tri") * env(0.4, 0.02, 0.2) * 0.4, place(blank(0.8), sweep(260, 1000, 0.4, "tri") * env(0.4, 0.02, 0.2) * 0.35, 0.12), whoosh(0.5, 600, 3000, 0.4)), 1.0, 0.35)
    s["skillReady"] = mx(*[place(blank(0.6), bell(mtof(m), 0.4) * 0.35, i * 0.05) for i, m in enumerate((81, 86, 93))])
    # ---- foes
    s["alert"] = voice(300, 460, 0.16, "a", 0.5, 0.3)
    s["growl"] = mx(voice(110, 90, 0.5, "o", 0.6, 0.9), filt(noise(0.5), "lp", 500) * env(0.5, 0.05, 0.2) * 0.3)
    s["thrust"] = mx(whoosh(0.16, 1200, 4000, 0.7), voice(240, 180, 0.12, "a", 0.25, 0.3))
    s["foeSlash"] = blade(0.16, 1500, 5000, 0.7)
    s["dashFoe"] = whoosh(0.22, 600, 4500, 0.8)
    s["bark"] = mx(voice(380, 280, 0.12, "a", 0.6, 0.8), place(blank(0.4), voice(400, 300, 0.1, "a", 0.5, 0.8), 0.15))
    s["bite"] = mx(crunch(0.08, 800, 5000, 0.02, 0.9), thud(300, 150, 0.05, 0.4))
    s["slam"] = verb(mx(thud(70, 28, 0.7, 1.8), filt(noise(0.8), "lp", 700) * env(0.8, 0.004, 0.25) * 0.9, crunch(0.5, 200, 2500, 0.2, 0.5)), 1.0, 0.25)
    s["bow"] = mx(sweep(220, 160, 0.2, "tri") * env(0.2, 0.003, 0.08) * 0.5, whoosh(0.2, 1500, 4000, 0.4))
    s["arrowHit"] = mx(crunch(0.06, 500, 3000, 0.015, 0.6), thud(400, 200, 0.05, 0.3))
    s["cock"] = mx(crunch(0.05, 1500, 6000, 0.01, 0.6), place(blank(0.25), crunch(0.04, 1000, 5000, 0.01, 0.5), 0.09))
    s["gun"] = verb(mx(thud(120, 50, 0.3, 1.2), crunch(0.25, 300, 6000, 0.06, 1.1), filt(noise(0.6), "lp", 900) * env(0.6, 0.01, 0.2) * 0.4), 0.9, 0.25)
    s["throwFoe"] = whoosh(0.18, 800, 3000, 0.6)
    s["fuse"] = filt(noise(0.8), "bp", (2500, 7000)) * (0.6 + 0.4 * np.sin(2 * np.pi * 30 * tt(0.8))) * 0.4
    s["boom"] = verb(explosion(1.1, 1.0), 1.0, 0.25)
    s["caw"] = mx(voice(900, 700, 0.25, "a", 0.6, 1.2), place(blank(0.6), voice(850, 650, 0.22, "a", 0.5, 1.2), 0.3))
    s["fireball"] = mx(whoosh(0.4, 200, 1500, 0.7), filt(noise(0.4), "lp", 1200) * env(0.4, 0.01, 0.15) * 0.5)
    s["spiderDrop"] = mx(sweep(1200, 400, 0.25) * env(0.25, 0.005, 0.1) * 0.3, crunch(0.1, 2000, 7000, 0.03, 0.4))
    s["foeHurt"] = voice(260, 180, 0.14, "a", 0.5, 0.5)
    s["foeDie"] = mx(filt(noise(0.5), "bp", (200, 1500)) * env(0.5, 0.01, 0.18) * 0.6, whoosh(0.4, 1500, 300, 0.4, up=False))
    s["alarm"] = verb(mx(*[place(blank(1.6), bell(620, 0.5, 1.6) * 0.6, i * 0.22) for i in range(6)]), 1.0, 0.3)
    s["takedown"] = verb(mx(blade(0.2, 3000, 8000, 0.6), place(blank(0.8), ring(1800, 0.6, 0.35), 0.05)), 0.9, 0.3)
    # ---- bosses
    s["bossIntro"] = verb(mx(*[place(blank(3.0), taiko(55 + (i % 2) * 10, 0.6, 1.3), i * 0.3) for i in range(5)], place(blank(3.0), gong(70, 2.0) * 0.8, 1.5)), 1.6, 0.35)
    s["roar"] = verb(mx(voice(150, 90, 1.1, "o", 0.9, 1.4), filt(noise(1.1), "lp", 600) * adsr(1.1, 0.1, 0.3, 0.6, 0.4) * 0.4), 1.2, 0.3)
    s["bossDash"] = mx(whoosh(0.4, 300, 4000, 1.0), thud(120, 60, 0.2, 0.5))
    s["bossLeap"] = mx(whoosh(0.5, 200, 1800, 0.8), voice(200, 280, 0.3, "a", 0.5, 0.8))
    s["bossSlash"] = mx(blade(0.24, 900, 5000, 1.0), thud(160, 60, 0.15, 0.5))
    s["bossFan"] = mx(*[place(blank(0.5), whoosh(0.16, 1500, 5000, 0.5), i * 0.04) for i in range(5)])
    s["bossCall"] = verb(mx(voice(180, 220, 0.6, "o", 0.6, 0.8), place(blank(1.0), gong(140, 0.8) * 0.3, 0.2)), 1.2, 0.35)
    s["spikeUp"] = mx(crunch(0.2, 300, 4000, 0.06, 0.9), thud(200, 80, 0.12, 0.5))
    s["charge"] = sweep(200, 1400, 0.85, "saw") * adsr(0.85, 0.1, 0.4, 0.8, 0.1) * 0.25 + filt(noise(0.85), "bp", (1000, 5000)) * adsr(0.85, 0.3, 0.3, 0.6, 0.1) * 0.2
    s["beam"] = mx(tone(220, 0.9, "saw") * adsr(0.9, 0.01, 0.3, 0.7, 0.2) * 0.25, filt(noise(0.9), "bp", (800, 6000)) * adsr(0.9, 0.01, 0.3, 0.7, 0.2) * 0.4)
    s["vanish"] = mx(whoosh(0.35, 3000, 500, 0.7, up=False), filt(noise(0.4), "hp", 3000) * env(0.4, 0.01, 0.1) * 0.3)
    s["gust"] = filt(noise(2.0), "bp", (200, 1500)) * adsr(2.0, 0.3, 0.6, 0.7, 0.5) * (0.7 + 0.3 * np.sin(2 * np.pi * 1.5 * tt(2.0)))
    s["bubble"] = mx(*[place(blank(0.8), sweep(300 + RNG.random() * 300, 800 + RNG.random() * 600, 0.06) * env(0.06, 0.002, 0.03) * 0.4, RNG.random() * 0.7) for _ in range(9)])
    s["splashUp"] = mx(filt(noise(0.5), "bp", (400, 5000)) * env(0.5, 0.005, 0.15), thud(240, 90, 0.12, 0.5))
    s["bossDown"] = verb(mx(explosion(1.6, 1.2), place(blank(3.0), gong(60, 2.5) * 0.8, 0.3), place(blank(3.0), fanfare([57, 64, 69, 76, 81], 0.1, 1.2, 0.5), 0.9)), 1.6, 0.35)
    s["bossPhase"] = verb(mx(taiko(60, 0.6, 1.2), place(blank(1.0), taiko(60, 0.6, 1.2), 0.18), voice(160, 110, 0.6, "o", 0.5, 1.0)), 1.0, 0.3)
    # ---- traps
    s["saw"] = mx(tone(320, 0.5, "saw") * 0.12 + tone(640, 0.5, "saw") * 0.06, filt(noise(0.5), "bp", (2000, 6000)) * 0.12) * adsr(0.5, 0.02, 0.2, 0.8, 0.1)
    s["flame"] = filt(noise(0.7), "bp", (150, 2500)) * adsr(0.7, 0.03, 0.2, 0.6, 0.3) * 0.8
    s["pendulum"] = whoosh(0.45, 300, 2000, 0.7)
    s["barrier"] = verb(mx(sweep(150, 600, 0.5, "saw") * env(0.5, 0.01, 0.25) * 0.2, bell(880, 0.6) * 0.3), 1.0, 0.3)
    # ---- ambience
    t3 = tt(3.0)
    s["crickets"] = mx(*[place(blank(3.0), tone(4300 + RNG.random() * 600, 0.4) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 28 * tt(0.4)))) * env(0.4, 0.05, 0.2) * 0.12, RNG.random() * 2.5) for _ in range(6)])
    s["bambooWind"] = mx(filt(noise(3.0), "bp", (300, 1500)) * (0.4 + 0.4 * np.sin(2 * np.pi * 0.3 * t3)) * adsr(3.0, 0.8, 1, 1, 0.8), *[place(blank(3.0), crunch(0.08, 600, 2500, 0.03, 0.25), RNG.random() * 2.8) for _ in range(8)])
    s["owl"] = mx(place(blank(1.6), voice(380, 360, 0.35, "u", 0.4), 0.0), place(blank(1.6), voice(370, 340, 0.5, "u", 0.4), 0.55))
    s["birds"] = mx(*[place(blank(2.4), sweep(2400 + RNG.random() * 1500, 3200 + RNG.random() * 1500, 0.08) * env(0.08, 0.005, 0.03) * 0.35, RNG.random() * 2.2) for _ in range(12)])
    s["templeBell"] = verb(bell(mtof(57), 3.0, 0.8) * 0.6, 1.6, 0.4)
    s["wind"] = filt(noise(3.0), "bp", (200, 1200)) * (0.5 + 0.5 * np.sin(2 * np.pi * 0.25 * t3)) * adsr(3.0, 1.0, 1, 1, 1.0)
    s["fire"] = mx(filt(noise(3.0), "lp", 600) * adsr(3.0, 0.5, 1, 1, 0.8) * 0.5, *[place(blank(3.0), crunch(0.03, 1000, 6000, 0.008, 0.4), RNG.random() * 2.9) for _ in range(30)])
    s["bell"] = verb(mx(bell(mtof(64), 2.0) * 0.4, place(blank(2.6), bell(mtof(64), 2.0) * 0.3, 0.6)), 1.4, 0.4)
    s["waterfall"] = filt(noise(3.0), "bp", (300, 5000)) * adsr(3.0, 0.8, 1, 1, 0.8) * 0.7
    s["frogs"] = mx(*[place(blank(2.4), voice(240, 200, 0.12, "o", 0.4, 0.6), RNG.random() * 2.2) for _ in range(6)])
    s["snowWind"] = filt(noise(3.0), "bp", (500, 3000)) * (0.4 + 0.5 * np.sin(2 * np.pi * 0.2 * t3) ** 2) * adsr(3.0, 1.0, 1, 1, 1.0)
    s["rain"] = filt(noise(3.0), "bp", (1500, 8000)) * adsr(3.0, 0.6, 1, 1, 0.6) * 0.6 + mx(*[place(blank(3.0), crunch(0.02, 3000, 9000, 0.005, 0.3), RNG.random() * 2.95) for _ in range(40)])
    s["cityHum"] = mx((tone(60, 3.0, "saw") * 0.15 + tone(120, 3.0) * 0.1) * adsr(3.0, 0.6, 1, 1, 0.6), place(blank(3.0), sweep(400, 1200, 0.3) * env(0.3, 0.05, 0.1) * 0.15, 1.4))
    s["thunder"] = verb(mx(filt(noise(3.0), "lp", 300) * adsr(3.0, 0.02, 0.8, 0.4, 1.5) * 1.2, crunch(0.4, 100, 2000, 0.15, 0.6)), 1.6, 0.4)
    s["drip"] = verb(mx(*[place(blank(2.0), sweep(1800, 900, 0.05) * env(0.05, 0.001, 0.02) * 0.5, RNG.random() * 1.8) for _ in range(5)]), 0.9, 0.5)
    s["cave"] = filt(noise(3.0), "lp", 200) * adsr(3.0, 0.8, 1, 1, 0.8) * 0.8
    s["waves"] = filt(noise(3.0), "lp", 700) * (0.25 + 0.75 * np.maximum(0, np.sin(2 * np.pi * 0.33 * t3)) ** 2) * adsr(3.0, 0.8, 1, 1, 0.8)
    s["chimes"] = mx(*[place(blank(2.6), bell(mtof(m), 1.2) * 0.3, i * 0.22 + RNG.random() * 0.05) for i, m in enumerate((86, 90, 93, 88, 95))])
    s["spirit"] = verb(mx(sweep(600, 900, 2.0, "tri") * adsr(2.0, 0.6, 0.5, 0.6, 0.6) * 0.15, sweep(900, 700, 2.0, "tri") * adsr(2.0, 0.8, 0.5, 0.6, 0.6) * 0.12), 1.4, 0.5)
    return s


def write(name, y):
    y = np.asarray(y, dtype=np.float64)
    pk = np.max(np.abs(y)) or 1.0
    y = y / pk * 0.89
    fade = min(len(y), int(0.01 * SR)); y[-fade:] *= np.linspace(1, 0, fade)
    tmp = tempfile.NamedTemporaryFile(suffix=".wav", delete=False); tmp.close()
    with wave.open(tmp.name, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((y * 32767).astype(np.int16).tobytes())
    dst = os.path.join(OUT, f"sfx_moon_{name}.mp3")
    subprocess.run([ffmpeg(), "-v", "error", "-y", "-i", tmp.name, "-ac", "1", "-ar", "44100", "-b:a", "96k", dst], check=True)
    os.remove(tmp.name)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    only = set(filter(None, os.environ.get("MOON_ONLY", "").split(",")))
    n = 0
    for k, y in S().items():
        if only and k not in only: continue
        write(k, y); n += 1
    print("wrote", n, "sounds to", OUT)
