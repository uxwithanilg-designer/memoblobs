"""Gin Rummy Lounge sound pack — all original, all synthesized here (numpy + scipy, no samples).

Music: a lobby track and seven table tracks in lounge-jazz styles, each 60–95 s with a head, a solo chorus and a
varied head out, so the table rotates through them (src/gin/sound.ts) and never sounds like one loop:
  lobby   — solo piano with soft bass and brushes (calm)
  smoky   — medium swing: brushes and ride, walking bass, Rhodes comping, muted trumpet head, vibes solo
  bossa   — bossa nova: nylon guitar, rim and shaker, flute head, piano solo
  ballad  — slow ballad: piano, strings pad, tenor sax
  waltz   — jazz waltz in 3/4: vibes head, piano comping, piano solo
  shuffle — blues shuffle: organ, walking bass, clarinet head, organ solo
  velvet  — cool modal swing: Rhodes, harmon trumpet, vibes solo
  rain    — late-night chill: soft beat, Rhodes, vibes motif, piano solo
Effects: shuffle, deal, flip, pick, slide, drop, snap (a meld forms), knock, gin, biggin, undercut, win, lose, match,
matchlose, click, coin, deny, hint, select, turn, dead (a drawn hand), layoff.

Files are LOOP + TAIL seconds (the site's music player overlaps the tail with the next loop); the loop lengths go in
MUSIC_META in src/lib/audio.ts (printed at the end and written to manifest_gin.json).

usage: python scripts/gen_gin_audio.py <out-wav-dir> [--mp3 public/audio/arcade] [names...]
  names = lobby smoky bossa ballad waltz shuffle velvet rain sfx (default: everything)
"""
import json
import os
import subprocess
import sys
import zlib
from functools import lru_cache

import numpy as np
from scipy.signal import butter, fftconvolve, lfilter, sosfilt

SR = 48000
ARGS = sys.argv[1:]
OUT = ARGS[0] if ARGS else "gin_wav"
ARGS = ARGS[1:]
MP3 = None
if "--mp3" in ARGS:
    i = ARGS.index("--mp3"); MP3 = ARGS[i + 1]; ARGS = ARGS[:i] + ARGS[i + 2:]
ONLY = set(ARGS)
os.makedirs(OUT, exist_ok=True)
META = {"music": {}, "sfx": []}
RNG = np.random.default_rng(20261130)


def ffmpeg():
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return "ffmpeg"


def ns(d): return max(1, int(round(d * SR)))
def tt(n): return np.arange(int(n)) / SR
def midi(m): return 440.0 * 2 ** ((m - 69) / 12)
def nz(n, r=None): return (r or RNG).standard_normal(int(n))
def rng(name): return np.random.default_rng(zlib.crc32(str(name).encode()))


def _sos(kind, f, order=2):
    if isinstance(f, (list, tuple)):
        f = [min(SR * 0.45, max(20.0, x)) / (SR / 2) for x in f]
    else:
        f = min(SR * 0.45, max(20.0, f)) / (SR / 2)
    return butter(order, f, kind, output="sos")


def lp(x, f, o=2): return sosfilt(_sos("lowpass", f, o), x)
def hp(x, f, o=2): return sosfilt(_sos("highpass", f, o), x)
def bp(x, lo, hi, o=2): return sosfilt(_sos("bandpass", [lo, hi], o), x)


def pk(x, f, g_db, q=1.0):
    a = 10 ** (g_db / 40); w = 2 * np.pi * f / SR; al = np.sin(w) / (2 * q)
    b0, b1, b2 = 1 + al * a, -2 * np.cos(w), 1 - al * a
    a0, a1, a2 = 1 + al / a, -2 * np.cos(w), 1 - al / a
    return lfilter([b0 / a0, b1 / a0, b2 / a0], [1, a1 / a0, a2 / a0], x)


def fade(x, a=0.0, r=0.01):
    x = np.array(x, dtype=float)
    if a > 0: k = min(x.shape[-1], ns(a)); x[..., :k] *= np.linspace(0, 1, k)
    if r > 0: k = min(x.shape[-1], ns(r)); x[..., -k:] *= np.linspace(1, 0, k)
    return x


def release(n, d, rel):
    """1 until d seconds, then a smooth fall to 0 over rel seconds"""
    e = np.ones(int(n)); k = ns(d)
    if k < n:
        m = int(n) - k; r = min(m, ns(rel))
        e[k:k + r] = np.linspace(1, 0, r) ** 1.6
        e[k + r:] = 0
    return e


def attack(n, a):
    e = np.ones(int(n)); k = min(int(n), ns(a)); e[:k] = np.linspace(0, 1, k) ** 1.2; return e


def saw_add(f, n, top=9000.0, ph=0.0):
    """band-limited saw by additive synthesis; f may be a per-sample array"""
    t = tt(n)
    if np.ndim(f) == 0:
        f0 = float(f); phase = 2 * np.pi * f0 * t
    else:
        f0 = float(np.mean(f)); phase = 2 * np.pi * np.cumsum(f) / SR
    y = np.zeros(int(n)); k = 1
    while k * f0 < top and k < 40:
        y += np.sin(k * phase + ph * k) / k; k += 1
    return y * 0.6


def ks(f, dur, damp=0.997, bright=0.6, seed=0, pick=0.25):
    """Karplus-Strong plucked string, vectorised one period at a time"""
    N = max(2, int(round(SR / f)))
    total = ns(dur)
    r = np.random.default_rng(seed)
    exc = r.uniform(-1, 1, N)
    exc = lp(exc, 600 + 7000 * bright) if bright < 0.99 else exc
    # pick position comb: removes some harmonics like a real pluck
    d = max(1, int(N * pick)); exc = exc - np.roll(exc, d) * 0.5
    out = np.zeros(total + N)
    prev = exc.copy()
    out[:N] = prev
    o = N
    while o < total:
        nxt = damp * 0.5 * (prev + np.roll(prev, 1))
        k = min(N, total - o); out[o:o + k] = nxt[:k]; prev = nxt; o += N
    return out[:total]


# ================================================================ instruments
@lru_cache(maxsize=None)
def piano(m, dur, vel=0.8):
    f = midi(m); tail = 1.4; n = ns(dur + tail); t = tt(n)
    B = 0.00035
    y = np.zeros(n)
    dec = 2.6 * (261.6 / f) ** 0.55 + 0.35
    r = rng(f"p{m}")
    for k in range(1, 16):
        fk = k * f * np.sqrt(1 + B * k * k)
        if fk > 15000: break
        amp = (1 / k ** 1.15) * vel ** (0.4 + 0.14 * k)
        dk = dec / (1 + 0.42 * (k - 1))
        e = 0.6 * np.exp(-t / max(0.05, dk * 0.22)) + 0.4 * np.exp(-t / dk)
        ph = r.random() * 6.28
        y += amp * np.sin(2 * np.pi * fk * t + ph) * e
        if k <= 3 and m > 45: y += amp * 0.5 * np.sin(2 * np.pi * fk * 1.0008 * t + ph * 1.3) * e
    ham = lp(nz(ns(0.02), r), 2500 + 2500 * vel) * np.exp(-tt(ns(0.02)) / 0.004) * 0.25 * vel
    y[:len(ham)] += ham
    y *= release(n, dur, 0.18 if m > 40 else 0.3)
    return y * 0.22


@lru_cache(maxsize=None)
def epiano(m, dur, vel=0.8):
    f = midi(m); n = ns(dur + 0.9); t = tt(n)
    idx = (1.1 * vel) * np.exp(-t / 0.25) + 0.15
    y = np.sin(2 * np.pi * f * t + idx * np.sin(2 * np.pi * f * t)) * np.exp(-t / 1.9)
    y += np.sin(2 * np.pi * f * 2 * t) * np.exp(-t / 0.55) * 0.1
    y += np.sin(2 * np.pi * f * 14.0 * t) * np.exp(-t / 0.02) * 0.06 * vel
    y *= 1 + 0.08 * np.sin(2 * np.pi * 4.6 * t)
    return y * release(n, dur, 0.22) * 0.33 * (0.6 + 0.4 * vel)


@lru_cache(maxsize=None)
def vibes(m, dur, vel=0.8, motor=True):
    f = midi(m); n = ns(max(dur, 0.25) + 1.6); t = tt(n)
    y = np.sin(2 * np.pi * f * t) * np.exp(-t / 2.4)
    y += 0.22 * np.sin(2 * np.pi * f * 3.98 * t) * np.exp(-t / 0.32)
    y += 0.07 * np.sin(2 * np.pi * f * 9.86 * t) * np.exp(-t / 0.09)
    click = np.sin(2 * np.pi * 2200 * tt(ns(0.012))) * np.exp(-tt(ns(0.012)) / 0.002) * 0.15
    y[:len(click)] += click
    if motor: y *= 1 + 0.22 * np.sin(2 * np.pi * 5.1 * t)
    return y * release(n, max(dur, 0.25) + 0.5, 0.5) * 0.3 * vel


@lru_cache(maxsize=None)
def bass(m, dur, vel=0.8):
    f = midi(m); n = ns(dur + 0.25); t = tt(n)
    s = ks(f, dur + 0.25, 0.9975, 0.25, seed=m)
    body = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.9) * 0.8 + np.sin(2 * np.pi * 2 * f * t) * np.exp(-t / 0.35) * 0.25
    thump = lp(nz(ns(0.03), rng(f"b{m}")), 300) * np.exp(-tt(ns(0.03)) / 0.008) * 0.6
    y = lp(s, 900) * 0.7 + body
    y[:len(thump)] += thump
    return y * release(n, dur, 0.07) * 0.42 * vel


@lru_cache(maxsize=None)
def nylon(m, dur, vel=0.8):
    f = midi(m); n = ns(dur + 0.6)
    s = ks(f, dur + 0.6, 0.9965, 0.55, seed=m + 7, pick=0.18)
    s = pk(lp(s, 5000), 220, 3, 1.0)
    return s * release(n, dur + 0.2, 0.15) * 0.42 * vel


@lru_cache(maxsize=None)
def horn(m, dur, vel=0.8, kind="sax"):
    f = midi(m); n = ns(dur + 0.18); t = tt(n)
    v = 1 + 0.0065 * np.sin(2 * np.pi * 5.1 * t) * np.clip((t - 0.22) / 0.25, 0, 1)
    scoop = 1 - 0.012 * np.exp(-t / 0.05)
    fv = f * v * scoop
    src = saw_add(fv, n, 7000 if kind == "sax" else 9000)
    if kind == "sax":
        y = bp(src, 450, 950) + 0.7 * bp(src, 1300, 1900) + 0.3 * bp(src, 2500, 3200) + 0.25 * lp(src, 400)
        br = bp(nz(n, rng(f"s{m}")), 1200, 4200) * 0.05
    elif kind == "harmon":
        y = pk(hp(src, 700), 1700, 9, 1.4); y = lp(y, 4200) * 0.8
        br = bp(nz(n, rng(f"h{m}")), 2000, 6000) * 0.02
    elif kind == "clarinet":
        sq = np.zeros(n); ph = 2 * np.pi * np.cumsum(fv) / SR; k = 1
        while k * f < 6000: sq += np.sin(k * ph) / k; k += 2
        y = lp(sq, 2600) * 0.8; br = bp(nz(n, rng(f"c{m}")), 1500, 5000) * 0.03
    else:  # flute
        ph = 2 * np.pi * np.cumsum(fv) / SR
        y = np.sin(ph) + 0.22 * np.sin(2 * ph) + 0.06 * np.sin(3 * ph)
        br = bp(nz(n, rng(f"f{m}")), 2000, 7000) * (0.05 + 0.12 * np.exp(-t / 0.06))
    a = 0.045 if kind != "flute" else 0.06
    e = attack(n, a) * (0.85 + 0.15 * np.exp(-t / 0.3)) * release(n, dur, 0.09)
    return (y * (0.55 + 0.45 * vel) + br) * e * (0.5 if kind == "flute" else 0.42)


@lru_cache(maxsize=None)
def organ(m, dur, vel=0.8):
    f = midi(m); n = ns(dur + 0.12); t = tt(n)
    bars = [(0.5, 0.5), (1, 1.0), (2, 0.75), (3, 0.45), (4, 0.35), (6, 0.18), (8, 0.14)]
    y = np.zeros(n)
    for i, (h, a) in enumerate(bars):
        if f * h > 12000: continue
        y += a * np.sin(2 * np.pi * f * h * t * (1 + 0.0018 * np.sin(2 * np.pi * 6.3 * t + i)))
    y *= 1 + 0.18 * np.sin(2 * np.pi * 6.3 * t)
    click = hp(nz(ns(0.006), rng(f"o{m}")), 2000) * 0.25
    y[:len(click)] += click
    return y * attack(n, 0.006) * release(n, dur, 0.05) * 0.12 * vel


@lru_cache(maxsize=None)
def pad(m, dur, vel=0.8):
    f = midi(m); n = ns(dur + 0.6); r = rng(f"pad{m}")
    y = np.zeros(n)
    for i in range(3):
        y += saw_add(f * (1 + r.uniform(-0.004, 0.004)), n, 5000, r.random())
    y = lp(hp(y, 180), 2400)
    return y * attack(n, 0.5) * release(n, dur, 0.5) * 0.07 * vel


# ---------------------------------------------------------------- drums
@lru_cache(maxsize=None)
def ride(bell=False):
    n = ns(1.6); t = tt(n); r = rng("ride")
    fr = [3150, 4430, 5280, 6110, 7370, 8240]
    y = sum(np.sign(np.sin(2 * np.pi * x * t + r.random() * 6)) for x in fr) / 6
    y = bp(y, 5200, 11000) * np.exp(-t / 0.9) * 0.4 + hp(nz(n, r), 7000) * np.exp(-t / 0.5) * 0.25
    if bell: y += (np.sin(2 * np.pi * 2350 * t) + 0.6 * np.sin(2 * np.pi * 3380 * t)) * np.exp(-t / 0.5) * 0.25
    y[:ns(0.002)] *= np.linspace(0, 1, ns(0.002))
    return y * 0.5


@lru_cache(maxsize=None)
def brush_tap(seed=0):
    n = ns(0.12); t = tt(n); r = rng(f"bt{seed}")
    return (bp(nz(n, r), 2200, 7500) * np.exp(-t / 0.028) + bp(nz(n, r), 180, 420) * np.exp(-t / 0.02) * 0.6) * 0.55


@lru_cache(maxsize=None)
def brush_sweep(d=0.42, seed=0):
    n = ns(d); t = tt(n); r = rng(f"bs{seed}")
    return bp(nz(n, r), 1400, 6500) * np.sin(np.pi * t / d) ** 2 * 0.22


@lru_cache(maxsize=None)
def chick():
    n = ns(0.08); t = tt(n); r = rng("chick")
    return (hp(nz(n, r), 4500) * np.exp(-t / 0.018) + bp(nz(n, r), 600, 1200) * np.exp(-t / 0.012) * 0.4) * 0.4


@lru_cache(maxsize=None)
def kick(soft=1.0):
    n = ns(0.45); t = tt(n)
    f = 46 + 40 * np.exp(-t / 0.03)
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.22)
    return y * 0.8 * soft


@lru_cache(maxsize=None)
def snare_soft():
    n = ns(0.3); t = tt(n); r = rng("sn")
    return (bp(nz(n, r), 1200, 6000) * np.exp(-t / 0.11) * 0.5 + np.sin(2 * np.pi * 190 * t) * np.exp(-t / 0.05) * 0.35) * 0.6


@lru_cache(maxsize=None)
def rim():
    n = ns(0.1); t = tt(n); r = rng("rim")
    return (bp(nz(n, r), 1300, 2600) * np.exp(-t / 0.008) * 0.9 + np.sin(2 * np.pi * 820 * t) * np.exp(-t / 0.018) * 0.5) * 0.5


@lru_cache(maxsize=None)
def shaker():
    d = 0.09; n = ns(d); t = tt(n)
    return bp(nz(n, rng("sh")), 4500, 11000) * np.sin(np.pi * t / d) ** 2 * 0.25


@lru_cache(maxsize=None)
def conga(hi=True):
    n = ns(0.35); t = tt(n); f0 = 330 if hi else 220
    f = f0 * (1 + 0.15 * np.exp(-t / 0.02))
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.14) + bp(nz(n, rng("cg")), 1500, 5000) * np.exp(-t / 0.006) * 0.3) * 0.45


# ================================================================ harmony
NOTE = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
QUAL = {
    "maj7": [0, 4, 7, 11], "maj9": [0, 4, 7, 11, 14], "6": [0, 4, 7, 9], "69": [0, 4, 7, 9, 14], "maj7#11": [0, 4, 7, 11, 18],
    "m7": [0, 3, 7, 10], "m9": [0, 3, 7, 10, 14], "m11": [0, 3, 7, 10, 14, 17], "m6": [0, 3, 7, 9], "mmaj7": [0, 3, 7, 11],
    "7": [0, 4, 7, 10], "9": [0, 4, 7, 10, 14], "13": [0, 4, 7, 10, 14, 21], "7b9": [0, 4, 7, 10, 13], "7#11": [0, 4, 7, 10, 18],
    "7sus": [0, 5, 7, 10, 14], "m7b5": [0, 3, 6, 10], "dim7": [0, 3, 6, 9], "": [0, 4, 7], "m": [0, 3, 7],
}
SCALE = {
    "maj7": [0, 2, 4, 5, 7, 9, 11], "maj9": [0, 2, 4, 5, 7, 9, 11], "6": [0, 2, 4, 5, 7, 9, 11], "69": [0, 2, 4, 5, 7, 9, 11], "": [0, 2, 4, 5, 7, 9, 11],
    "maj7#11": [0, 2, 4, 6, 7, 9, 11], "m7": [0, 2, 3, 5, 7, 9, 10], "m9": [0, 2, 3, 5, 7, 9, 10], "m11": [0, 2, 3, 5, 7, 9, 10], "m": [0, 2, 3, 5, 7, 8, 10],
    "m6": [0, 2, 3, 5, 7, 9, 11], "mmaj7": [0, 2, 3, 5, 7, 9, 11], "7": [0, 2, 4, 5, 7, 9, 10], "9": [0, 2, 4, 5, 7, 9, 10], "13": [0, 2, 4, 5, 7, 9, 10],
    "7b9": [0, 1, 4, 5, 7, 8, 10], "7#11": [0, 2, 4, 6, 7, 9, 10], "7sus": [0, 2, 4, 5, 7, 9, 10], "m7b5": [0, 1, 3, 5, 6, 8, 10], "dim7": [0, 2, 3, 5, 6, 8, 9, 11],
}


def chord(name):
    r = NOTE[name[0]]; rest = name[1:]
    if rest[:1] == "b": r -= 1; rest = rest[1:]
    elif rest[:1] == "#": r += 1; rest = rest[1:]
    return r % 12, rest


def tones(name):
    r, q = chord(name); return [(r + i) % 12 for i in QUAL[q]]


def scale(name):
    r, q = chord(name); return sorted({(r + i) % 12 for i in SCALE[q]})


def near(pc, ref, lo=None, hi=None):
    """the pitch of class pc nearest to ref (inside lo..hi)"""
    best = None
    for o in range(-2, 12):
        m = pc + 12 * o
        if lo is not None and m < lo: continue
        if hi is not None and m > hi: continue
        if best is None or abs(m - ref) < abs(best - ref): best = m
    return best


def voicing(name, lo=50, top=67):
    """a rootless jazz voicing (3rd, 7th, then colour tones) packed between lo and top"""
    r, q = chord(name); iv = QUAL[q]
    want = [i for i in iv if i % 12 not in (0, 7)] or iv
    if len(want) < 3: want = iv
    out = []
    for i in want[:4]:
        pc = (r + i) % 12; m = lo + (pc - lo) % 12
        while m in out: m += 12
        out.append(m)
    out.sort()
    while out[-1] > top + 2: out[-1] -= 12; out.sort()
    return out


# ================================================================ the song engine
class Song:
    def __init__(self, name, bpm, bars, beats=4, swing=0.0, rt=1.6, tail=2.4):
        self.name, self.bpm, self.bars, self.beats, self.swing = name, bpm, bars, beats, swing
        self.beat = 60.0 / bpm; self.L = bars * beats * self.beat; self.Ls = int(round(self.L * SR))
        self.N = self.Ls + ns(tail)
        self.bus = {k: np.zeros((2, self.N)) for k in ("drums", "music", "bass", "rev")}
        self.r = rng(name); self.rt = rt

    def T(self, bar, beat):
        """time of a beat position; off-beat 8ths swing"""
        b = int(np.floor(beat)); frac = beat - b
        if self.swing and abs(frac - 0.5) < 1e-6: frac = self.swing
        return (bar * self.beats + b + frac) * self.beat

    def put(self, bus, x, t, g=1.0, pan=0.0, rv=0.15, hum=0.006):
        if hum: t += self.r.uniform(-hum, hum); g *= 1 + self.r.uniform(-0.08, 0.08)
        i = int(round(t * SR))
        if i >= self.N: return
        if i < 0: x = x[-i:]; i = 0
        k = min(len(x), self.N - i)
        a = (max(-1, min(1, pan)) + 1) * np.pi / 4
        seg = x[:k] * g
        self.bus[bus][0, i:i + k] += seg * np.cos(a) * 1.414
        self.bus[bus][1, i:i + k] += seg * np.sin(a) * 1.414
        if rv:
            self.bus["rev"][0, i:i + k] += seg * rv * np.cos(a); self.bus["rev"][1, i:i + k] += seg * rv * np.sin(a)

    def render(self, target=-18.0, warm=None):
        N, Ls = self.N, self.Ls
        ir = make_ir(self.rt, zlib.crc32(self.name.encode()) % 997)
        rev = np.stack([fftconvolve(self.bus["rev"][c], ir[c])[:N] for c in range(2)])
        mix = self.bus["drums"] + self.bus["music"] + self.bus["bass"] + rev * 0.55
        mix = np.stack([hp(mix[c], 30) for c in range(2)])
        if warm: mix = np.stack([lp(mix[c], warm) for c in range(2)])
        C = fold(mix, Ls)
        g = 10 ** ((target - lufs(C)) / 20)
        out = mix * g
        peak = np.max(np.abs(fold(out, Ls)))
        if peak > 0.9: out = np.tanh(out / 0.9 * 1.05) * 0.9 / np.tanh(1.05)
        out = fade(out, 0, 0.6)
        write_wav("music_gin_" + self.name, out)
        META["music"][self.name] = {"loop": round(self.L, 6), "bpm": self.bpm, "lufs": round(lufs(fold(out, Ls)), 2)}
        print("music", self.name, round(self.L, 3), "s", flush=True)


def make_ir(rt, seed):
    r = np.random.default_rng(seed); n = int(rt * 1.1 * SR); t = np.arange(n) / SR; out = []
    for c in range(2):
        w = r.standard_normal(n)
        ir = lp(w, 5000) * 10 ** (-3 * t / rt) + 0.5 * hp(w, 3000) * 10 ** (-3 * t / (rt * 0.4))
        ir = hp(ir, 200) * np.minimum(1, t / 0.006)
        out.append(ir)
    ir = np.array(out); ir /= np.sqrt(np.sum(ir ** 2) / 2)
    return np.concatenate([np.zeros((2, int(0.02 * SR))), ir], axis=1)


def fold(x, Ls):
    C = x[:, :Ls].copy(); o = Ls
    while o < x.shape[1]:
        k = min(Ls, x.shape[1] - o); C[:, :k] += x[:, o:o + k]; o += k
    return C


_K1 = ([1.53512485958697, -2.69169618940638, 1.19839281085285], [1.0, -1.69065929318241, 0.73248077421585])
_K2 = ([1.0, -2.0, 1.0], [1.0, -1.99004745483398, 0.99007225036621])


def lufs(x):
    x = np.atleast_2d(x)
    y = lfilter(*_K2, lfilter(*_K1, x, axis=1), axis=1)
    blk, hop = int(0.4 * SR), int(0.1 * SR)
    cs = np.concatenate([np.zeros((y.shape[0], 1)), np.cumsum(y ** 2, axis=1)], axis=1)
    st = np.arange(0, max(1, y.shape[1] - blk), hop)
    ms = ((cs[:, st + blk] - cs[:, st]) / blk).sum(axis=0)
    ld = -0.691 + 10 * np.log10(ms + 1e-12)
    g = ms[ld > -70]
    if not len(g): return -70.0
    rel = -0.691 + 10 * np.log10(g.mean()) - 10
    g = ms[(ld > -70) & (ld > rel)]
    return float(-0.691 + 10 * np.log10(g.mean()))


def write_wav(name, y, peak=None):
    import wave
    y = np.asarray(y, dtype=np.float64)
    if y.ndim == 1: y = np.stack([y, y])
    if peak: y = y / (np.max(np.abs(y)) + 1e-9) * peak
    y = np.clip(y, -1, 1)
    d = (RNG.random(y.shape) - RNG.random(y.shape)) / 32768
    pcm = np.clip(np.round((y + d) * 32767), -32768, 32767).astype(np.int16)
    path = os.path.join(OUT, name + ".wav")
    with wave.open(path, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.T.tobytes())
    if MP3:
        q = "4" if name.startswith("music") else "4"
        subprocess.run([ffmpeg(), "-y", "-hide_banner", "-loglevel", "error", "-i", path, "-codec:a", "libmp3lame", "-q:a", q, os.path.join(MP3, name + ".mp3")], check=True)


# ================================================================ composition helpers
def chart(prog, beats):
    """[(bar, beat, chord, length in beats)] from bars like 'Dm7 G7' (two chords split the bar)"""
    out = []
    for b, bar in enumerate(prog):
        cs = bar.split()
        ln = beats / len(cs)
        for i, c in enumerate(cs): out.append((b, i * ln, c, ln))
    return out


def chord_at(ch, bar, beat):
    cur = ch[0][2]
    for b, bt, c, ln in ch:
        if (b, bt) <= (bar, beat + 1e-9): cur = c
        else: break
    return cur


def walk(S, ch, bars, inst=bass, lo=31, hi=52, g=1.0, two=False):
    """a walking bass line: root on the chord, chord/scale tones between, a chromatic approach into the next chord"""
    r = S.r
    prev = near(chord(ch[0][2])[0], 40, lo, hi)
    for idx, (b, bt, c, ln) in enumerate(ch):
        if b >= bars: break
        nxt = ch[(idx + 1) % len(ch)][2]
        root = near(chord(c)[0], prev, lo, hi)
        nroot = near(chord(nxt)[0], root, lo, hi)
        steps = int(round(ln)) if not two else max(1, int(round(ln / 2)))
        dur = ln / steps
        notes = [root]
        tns = tones(c); sc = scale(c)
        for k in range(1, steps):
            if k == steps - 1:
                m = nroot + (1 if r.random() < 0.5 else -1) if r.random() < 0.7 else near(tns[2 % len(tns)], notes[-1], lo, hi)
            else:
                pool = tns if r.random() < 0.6 else sc
                cand = [near(pc, notes[-1] + r.choice([-4, -2, 2, 4, 5, -5]), lo, hi) for pc in pool]
                cand = [x for x in cand if x is not None and x != notes[-1]]
                m = min(cand, key=lambda x: abs(x - (notes[-1] + (nroot - root) / steps))) if cand else notes[-1]
            notes.append(m)
        for k, m in enumerate(notes):
            S.put("bass", inst(int(m), round(dur * S.beat * 0.92, 3), round(0.75 + 0.2 * (k == 0), 2)), S.T(b, bt + k * dur), g, -0.05, 0.05)
        prev = notes[-1]


def comp(S, ch, bars, inst, g=0.6, style="charleston", lo=50, top=67, pan=0.25, rv=0.2, vel=0.7):
    r = S.r
    for b, bt, c, ln in ch:
        if b >= bars: break
        v = voicing(c, lo, top)
        if style == "charleston":
            hits = [(0, 1.2), (1.5, 0.45)] if ln >= 4 else [(0, 0.9)]
            if r.random() < 0.3: hits = [(-0.5, 1.4)] if (b, bt) != (0, 0) else hits
            if r.random() < 0.25 and ln >= 4: hits = [(1, 0.4), (2.5, 1.2)]
        elif style == "ballad":
            hits = [(0, ln * 0.95)]
        elif style == "waltz":
            hits = [(0, 0.8), (1.5, 0.9)] if ln >= 3 else [(0, 0.8)]
        elif style == "shuffle":
            hits = [(k + 0.5, 0.3) for k in range(int(ln))]
        else:  # pad / whole
            hits = [(0, ln)]
        for off, d in hits:
            t = S.T(b, bt + off) if off >= 0 else S.T(b, bt) + off * S.beat
            vv = round(min(1, vel * (0.85 + 0.3 * r.random())), 2)
            for i, m in enumerate(v):
                S.put("music", inst(int(m), round(d * S.beat, 3), vv), t + i * 0.004, g / len(v) ** 0.5, pan, rv)


def melody(S, ch, bar0, bars, seed, density=0.65, lo=62, hi=81, rest_end=True, longs=False):
    """a phrase-based tune: chord tones on strong beats, scale steps between, arcs that breathe"""
    r = np.random.default_rng(seed)
    out = []
    prev = (lo + hi) // 2
    for pb in range(bar0, bar0 + bars, 2):
        # a two-bar phrase: pick a rhythm, walk toward a target chord tone
        grid = []
        for bb in (pb, pb + 1):
            for k in range(S.beats * 2):
                grid.append((bb, k / 2))
        keep = []
        for i, (bb, bt) in enumerate(grid):
            strong = abs(bt - round(bt)) < 1e-6
            p = density * (1.15 if strong else 0.8)
            if longs and not strong: p *= 0.35
            if rest_end and bb == pb + 1 and bt >= S.beats - 1.5: p *= 0.15
            if r.random() < p: keep.append((bb, bt))
        if not keep: keep = [(pb, 0)]
        for j, (bb, bt) in enumerate(keep):
            if bb >= bar0 + bars: break
            c = chord_at(ch, bb % len(set(x[0] for x in ch)), bt)
            strong = abs(bt - round(bt)) < 1e-6
            pool = tones(c) if strong or r.random() < 0.45 else scale(c)
            target = prev + int(r.choice([-3, -2, -1, 1, 2, 3, 4, -4]))
            target = max(lo + 2, min(hi - 2, target))
            m = near(int(r.choice(pool)), target, lo, hi)
            cands = [near(pc, target, lo, hi) for pc in pool]
            cands = [x for x in cands if x is not None]
            m = min(cands, key=lambda x: abs(x - target) + (0.5 if x == prev else 0)) if cands else m
            nxt = keep[j + 1] if j + 1 < len(keep) else (bb + (1 if bt >= S.beats - 0.5 else 0), (bt + 1.0) % S.beats)
            gap = (nxt[0] - bb) * S.beats + nxt[1] - bt
            d = max(0.4, min(3.0, gap)) * (0.92 if gap < 2 else 0.85)
            out.append((bb, bt, int(m), d))
            prev = m
    return out


def play_line(S, line, inst, g=0.6, pan=0.0, rv=0.25, vel=0.8, kw=None):
    kw = kw or {}
    for bb, bt, m, d in line:
        S.put("music", inst(m, round(d * S.beat, 3), round(vel, 2), **kw), S.T(bb, bt), g, pan, rv)


def solo(S, ch, bar0, bars, seed, lo=60, hi=84, dens=0.85):
    """an improvised 8th-note line: runs and turns over the chord scales, chord tones on the beat, breaths between"""
    r = np.random.default_rng(seed)
    out = []; prev = (lo + hi) // 2; direction = 1
    bar = bar0
    while bar < bar0 + bars:
        plen = int(r.choice([1, 2, 2, 3]))
        start = float(r.choice([0, 0.5, 1, 0.5]))
        for bb in range(bar, min(bar0 + bars, bar + plen)):
            k = start if bb == bar else 0.0
            while k < S.beats - (0.5 if bb == bar + plen - 1 else 0):
                c = chord_at(ch, bb % (max(x[0] for x in ch) + 1), k)
                strong = abs(k - round(k)) < 1e-6
                pool = tones(c) if strong else scale(c)
                if r.random() < 0.18: direction = -direction
                if prev > hi - 4: direction = -1
                if prev < lo + 4: direction = 1
                cand = sorted({near(pc, prev + direction * 2, lo, hi) for pc in pool} - {None})
                cand = [x for x in cand if (x - prev) * direction > 0] or cand
                m = min(cand, key=lambda x: abs(x - (prev + direction * 2)))
                if r.random() < 0.12 and strong: m = m + direction  # a chromatic passing note
                if r.random() < dens:
                    out.append((bb, k, int(m), 0.48 if r.random() < 0.8 else 0.95))
                prev = m
                k += 0.5 if r.random() < 0.85 else 1.0
        bar += plen
        if r.random() < 0.5: bar += 0  # phrases can butt up
    return out


def kit_swing(S, bars, ride_g=0.24, brush=True, beats=4):
    for b in range(bars):
        for k in range(beats):
            S.put("drums", ride(k == 0 and b % 4 == 0), S.T(b, k), ride_g * (1.0 if k % 2 else 0.85), 0.35, 0.05, 0.004)
            if beats == 4 and k in (1, 3): S.put("drums", ride(), S.T(b, k + 0.5), ride_g * 0.6, 0.35, 0.05, 0.004)
            if beats == 3 and k == 2: S.put("drums", ride(), S.T(b, k + 0.5), ride_g * 0.55, 0.35, 0.05, 0.004)
        if beats == 4:
            for k in (1, 3): S.put("drums", chick(), S.T(b, k), 0.35, -0.3, 0, 0.003)
            if brush:
                for k in range(4): S.put("drums", brush_sweep(0.42, (b * 4 + k) % 5), S.T(b, k), 0.5, -0.15, 0.05)
                for k in (1, 3): S.put("drums", brush_tap(k), S.T(b, k), 0.5, -0.1, 0.1)
        else:
            S.put("drums", chick(), S.T(b, 1), 0.3, -0.3, 0)
            if brush: S.put("drums", brush_sweep(0.9, b % 5), S.T(b, 0), 0.5, -0.15, 0.05); S.put("drums", brush_tap(b), S.T(b, 2), 0.4, -0.1, 0.1)
        if S.r.random() < 0.18: S.put("drums", brush_tap(9), S.T(b, beats - 1 + 0.5), 0.35, -0.1, 0.1)
        if b % 8 == 7: S.put("drums", kick(0.5), S.T(b, beats - 1 + 0.5), 0.5, 0, 0.05)


# ================================================================ the tracks
def head_and_solo(S, ch, form, lead, lead_kw, solo_inst, solo_kw, seed, lead_g=0.55, solo_g=0.5, lo=62, hi=81, dens=0.6, out_inst=None, out_kw=None, longs=False, s_lo=60, s_hi=84, solo2=None):
    """chorus 1: the head, chorus 2 (and 3): solos, last chorus: the head again with a new ending on another voice"""
    head = melody(S, ch, 0, form, seed, dens, lo, hi, longs=longs)
    play_line(S, head, lead, lead_g, 0.08, 0.3, 0.8, lead_kw)
    play_line(S, solo(S, ch, form, form, seed + 1, s_lo, s_hi), solo_inst, solo_g, -0.12, 0.28, 0.75, solo_kw)
    last = 2 * form
    if solo2:
        inst2, kw2 = solo2
        play_line(S, solo(S, ch, 2 * form, form, seed + 3, s_lo, s_hi), inst2, solo_g, 0.12, 0.28, 0.75, kw2)
        last = 3 * form
    head2 = [(b + last, bt, m, d) for b, bt, m, d in head if b < form - 4] + [(b + last, bt, m, d) for b, bt, m, d in melody(S, ch, form - 4, 4, seed + 2, dens, lo, hi, longs=longs)]
    play_line(S, head2, out_inst or lead, lead_g, 0.0, 0.3, 0.78, out_kw if out_inst else lead_kw)


def tile(prog, n): return [prog[i % len(prog)] for i in range(n)]


def t_smoky():
    A = ["Fmaj7", "D7", "Gm7", "C7", "Am7 D7", "Gm7 C7", "Fmaj7", "Gm7 C7"]
    B = ["Cm7 F7", "Bbmaj7", "Bbm7 Eb7", "Am7 D7", "Gm7", "C7", "Fmaj7 D7", "Gm7 C7"]
    form = A + B; bars = 3 * len(form)
    S = Song("smoky_action", 132, bars, 4, 0.64, 1.5)
    ch = chart(tile(form, bars), 4)
    walk(S, ch, bars)
    comp(S, ch, bars, epiano, 0.55, "charleston", 52, 68, -0.25, 0.2)
    kit_swing(S, bars)
    head_and_solo(S, chart(form, 4), len(form), horn, {"kind": "harmon"}, vibes, {}, 4101, 0.5, 0.55, 64, 82, out_inst=vibes, out_kw={})
    S.render(-18.5)


def t_bossa():
    form = ["Dm9", "Dm9", "Em7b5 A7b9", "Dm9", "Gm9", "C7", "Fmaj7", "Bbmaj7 A7", "Dm9", "G13", "Gm9", "C9", "Fmaj9", "Bbmaj7", "Em7b5", "A7b9"]
    bars = 3 * len(form)
    S = Song("bossa_action", 136, bars, 4, 0.0, 1.4)
    ch = chart(tile(form, bars), 4)
    r = S.r
    for b, bt, c, ln in ch:
        root = chord(c)[0]; rt = near(root, 38, 31, 46); fifth = rt + 7 if rt + 7 <= 50 else rt - 5
        if ln >= 4:
            for off, m, d in ((0, rt, 1.4), (1.5, fifth, 0.45), (2, fifth, 1.4), (3.5, rt, 0.45)):
                S.put("bass", bass(int(m), round(d * S.beat, 3), 0.8), S.T(b, bt + off), 0.9, 0, 0.05)
        else:
            S.put("bass", bass(int(rt), round(1.4 * S.beat, 3), 0.8), S.T(b, bt), 0.9, 0, 0.05)
        v = voicing(c, 50, 66)
        pat = [0, 1.5, 3] if b % 2 == 0 else [0.5, 2, 3.5]
        for off in pat:
            if off >= ln: continue
            for i, m in enumerate(v): S.put("music", nylon(int(m), round(0.8 * S.beat, 3), 0.75), S.T(b, bt + off) + i * 0.012, 0.42, -0.3, 0.12)
    for b in range(bars):
        for k, off in enumerate([0, 0.75, 1.5, 2.5, 3.0] if b % 2 == 0 else [0.5, 1.5, 2.25, 3.0]):
            S.put("drums", rim(), S.T(b, off), 0.4, 0.25, 0.08)
        for k in range(8): S.put("drums", shaker(), S.T(b, k / 2), 0.55 if k % 2 else 0.4, -0.35, 0.03, 0.004)
        S.put("drums", kick(0.55), S.T(b, 0), 0.7, 0, 0); S.put("drums", kick(0.45), S.T(b, 2), 0.5, 0, 0)
        if r.random() < 0.4: S.put("drums", conga(b % 2 == 0), S.T(b, 3.5), 0.35, 0.4, 0.1)
    head_and_solo(S, chart(form, 4), len(form), horn, {"kind": "flute"}, piano, {}, 5202, 0.5, 0.55, 67, 86, 0.5, out_inst=vibes, out_kw={}, longs=True, s_lo=62, s_hi=84)
    S.render(-18.5)


def t_ballad():
    form = ["Ebmaj7", "Cm9", "Fm9", "Bb13", "Gm7 C7b9", "Fm9 Bb7", "Ebmaj7 Ab9", "Gm7 C7", "Fm9", "Bb7", "Ebmaj7", "Abmaj7#11"]
    bars = 2 * len(form)
    S = Song("ballad_action", 66, bars, 4, 0.62, 2.2, 3.2)
    ch = chart(tile(form, bars), 4)
    walk(S, ch, bars, two=True, g=0.85)
    # piano: broken voicings
    for b, bt, c, ln in ch:
        v = voicing(c, 52, 70); rt = near(chord(c)[0], 46, 40, 52)
        S.put("music", piano(int(rt), round(ln * S.beat, 3), 0.6), S.T(b, bt), 0.5, -0.15, 0.3)
        for i, m in enumerate(v): S.put("music", piano(int(m), round((ln - i * 0.5) * S.beat, 3), 0.55), S.T(b, bt + 0.5 + i * 0.5 * (ln / 4)), 0.4, -0.1 + i * 0.08, 0.32)
        for m in v[1:]: S.put("music", pad(int(m + 12), round(ln * S.beat, 3), 0.8), S.T(b, bt), 0.55, 0.3, 0.3)
    for b in range(bars):
        for k in range(4): S.put("drums", brush_sweep(0.85, (b + k) % 5), S.T(b, k), 0.45, -0.2, 0.08)
        for k in (1, 3): S.put("drums", brush_tap(k), S.T(b, k), 0.3, -0.1, 0.1)
        S.put("drums", ride(), S.T(b, 0), 0.12, 0.35, 0.1)
    line = melody(S, chart(form, 4), 0, len(form), 6303, 0.4, 60, 77, longs=True)
    play_line(S, line, horn, 0.5, 0.1, 0.35, 0.75, {"kind": "sax"})
    line2 = [(b + len(form), bt, m, d) for b, bt, m, d in melody(S, chart(form, 4), 0, len(form), 6304, 0.45, 62, 80, longs=True)]
    play_line(S, line2, piano, 0.55, 0.05, 0.35, 0.8)
    S.render(-19.5)


def t_waltz():
    form = ["Bbmaj7", "Gm7", "Cm7", "F7", "Dm7", "G7", "Cm7", "F7", "Ebmaj7", "Ebm6", "Dm7", "G7b9", "Cm7", "F7", "Bbmaj7", "Cm7 F7"]
    bars = 4 * len(form)
    S = Song("waltz_action", 156, bars, 3, 0.64, 1.6)
    ch = chart(tile(form, bars), 3)
    walk(S, ch, bars, g=0.9)
    comp(S, ch, bars, piano, 0.5, "waltz", 52, 68, -0.25, 0.25)
    kit_swing(S, bars, 0.3, True, 3)
    head_and_solo(S, chart(form, 3), len(form), vibes, {}, piano, {}, 7404, 0.6, 0.55, 65, 84, 0.55, out_inst=horn, out_kw={"kind": "flute"}, longs=True, solo2=(vibes, {}))
    S.render(-18.5)


def t_shuffle():
    form = ["G7", "C7", "G7", "Dm7 G7", "C7", "C#dim7", "G7", "Bm7 E7", "Am7", "D7", "G7 E7", "Am7 D7"]
    bars = 3 * len(form)
    S = Song("shuffle_action", 112, bars, 4, 0.667, 1.4)
    ch = chart(tile(form, bars), 4)
    walk(S, ch, bars, g=0.95)
    comp(S, ch, bars, organ, 0.55, "shuffle", 52, 70, -0.2, 0.18, 0.7)
    for b in range(bars):
        for k in range(4):
            S.put("drums", ride(), S.T(b, k), 0.2, 0.35, 0.05)
            S.put("drums", ride(), S.T(b, k + 0.5), 0.13, 0.35, 0.05)
        for k in (1, 3): S.put("drums", snare_soft(), S.T(b, k), 0.45, -0.1, 0.12)
        S.put("drums", kick(0.6), S.T(b, 0), 0.6, 0, 0); S.put("drums", kick(0.45), S.T(b, 2), 0.45, 0, 0)
        for k in (1, 3): S.put("drums", chick(), S.T(b, k), 0.3, -0.3, 0)
    # a bluesy head: blues scale riffs
    blues = [7, 10, 0, 1, 2, 5]  # G blues: G Bb C C# D F
    def riff(bar0, seed):
        rr = np.random.default_rng(seed); out = []; prev = 74
        for b in range(bar0, bar0 + 2):
            k = 0.0 if b == bar0 else 0.5
            while k < (4 if b == bar0 else 2.5):
                pc = int(rr.choice(blues)); m = near(pc, prev + int(rr.choice([-3, -2, 2, 3])), 64, 82)
                d = float(rr.choice([0.5, 0.5, 1.0]))
                out.append((b, k, m, d * 0.9)); prev = m; k += d
        return out
    head = []
    for p in range(0, 12, 4): head += riff(p, 9000 + p % 8)
    play_line(S, head, horn, 0.5, 0.1, 0.25, 0.8, {"kind": "clarinet"})
    solo_line = solo(S, chart(form, 4), 12, 12, 9101, 60, 82)
    play_line(S, solo_line, organ, 0.9, -0.1, 0.2, 0.85)
    head3 = [(b + 24, bt, m, d) for b, bt, m, d in head[:len(head) * 2 // 3]] + [(b + 24, bt, m, d) for b, bt, m, d in riff(8, 9333)]
    play_line(S, head3, horn, 0.5, 0.1, 0.25, 0.8, {"kind": "sax"})
    S.render(-18.5)


def t_velvet():
    form = ["Cm11", "Cm11", "Cm11", "Cm11", "Abmaj7#11", "Abmaj7#11", "G7sus", "G7b9", "Cm11", "Cm11", "Ebmaj7", "D7sus", "Fm9", "Bb13", "Ebmaj7 Abmaj7", "Dm7b5 G7b9"]
    bars = 3 * len(form)
    S = Song("velvet_action", 118, bars, 4, 0.62, 1.7)
    ch = chart(tile(form, bars), 4)
    walk(S, ch, bars, g=0.95)
    comp(S, ch, bars, epiano, 0.5, "charleston", 50, 67, -0.25, 0.25, 0.6)
    kit_swing(S, bars, 0.3, True)
    head_and_solo(S, chart(form, 4), len(form), horn, {"kind": "harmon"}, vibes, {}, 9606, 0.5, 0.55, 62, 80, 0.5, out_inst=horn, out_kw={"kind": "sax"}, longs=True)
    S.render(-18.5)


def t_rain():
    form = ["Fmaj9", "Em7 A7b9", "Dm9", "Cm9 F13", "Bbmaj7", "Bbm6", "Am7 D7b9", "Gm9 C13"]
    bars = 4 * len(form)
    S = Song("rain_action", 84, bars, 4, 0.58, 1.8)
    ch = chart(tile(form, bars), 4)
    for b, bt, c, ln in ch:
        rt = near(chord(c)[0], 38, 29, 45)
        S.put("bass", bass(int(rt), round(min(ln, 2) * S.beat * 0.9, 3), 0.8), S.T(b, bt), 1.0, 0, 0.03)
        if ln >= 4: S.put("bass", bass(int(rt + 7 if rt + 7 < 48 else rt - 5), round(0.9 * S.beat, 3), 0.7), S.T(b, bt + 2.5), 0.8, 0, 0.03)
        v = voicing(c, 52, 69)
        for i, m in enumerate(v): S.put("music", epiano(int(m), round(ln * S.beat * 0.9, 3), 0.6), S.T(b, bt) + i * 0.015, 0.36, -0.2 + i * 0.12, 0.25)
    for b in range(bars):
        S.put("drums", kick(0.9), S.T(b, 0), 0.8, 0, 0); S.put("drums", kick(0.7), S.T(b, 2.5), 0.6, 0, 0)
        for k in (1, 3): S.put("drums", snare_soft(), S.T(b, k), 0.5, -0.05, 0.15)
        for k in range(8): S.put("drums", chick(), S.T(b, k / 2), 0.32 if k % 2 else 0.22, 0.3, 0)
    motif = melody(S, chart(form, 4), 0, 8, 1107, 0.45, 70, 86)
    for rep in (0, 8, 24):
        play_line(S, [(b + rep, bt, m, d) for b, bt, m, d in motif], vibes, 0.42, 0.25, 0.3, 0.7)
    play_line(S, solo(S, chart(form, 4), 16, 8, 1108, 62, 82, 0.7), piano, 0.55, -0.1, 0.3, 0.7)
    S.render(-19.0, warm=9000)


def t_lobby():
    form = ["Cmaj9", "Am9", "Dm9", "G13", "Em7 A7b9", "Dm9 G13", "Cmaj7 Am7", "Dm9 G7b9"]
    bars = 4 * len(form)
    S = Song("lobby_calm", 88, bars, 4, 0.6, 2.0, 3.0)
    ch = chart(tile(form, bars), 4)
    walk(S, ch, bars, two=True, g=0.75)
    for b, bt, c, ln in ch:
        v = voicing(c, 53, 70)
        for off in ((0,) if ln < 4 else (0, 2.5)):
            for i, m in enumerate(v): S.put("music", piano(int(m), round(1.6 * S.beat, 3), 0.5), S.T(b, bt + off) + i * 0.01, 0.38, -0.15 + i * 0.1, 0.3)
    for b in range(bars):
        for k in range(4): S.put("drums", brush_sweep(0.6, (b + k) % 5), S.T(b, k), 0.32, -0.2, 0.08)
        for k in (1, 3): S.put("drums", brush_tap(k), S.T(b, k), 0.22, -0.1, 0.1)
    for i, rep in enumerate((0, 8, 16, 24)):
        line = melody(S, chart(form, 4), 0, 8, 1500 + (i % 2) * 7 + (i // 2), 0.5, 67, 86, longs=True)
        play_line(S, [(b + rep, bt, m, d) for b, bt, m, d in line], piano if i != 2 else vibes, 0.55, 0.12, 0.32, 0.65)
    S.render(-20.0)


TRACKS = {"lobby": t_lobby, "smoky": t_smoky, "bossa": t_bossa, "ballad": t_ballad, "waltz": t_waltz, "shuffle": t_shuffle, "velvet": t_velvet, "rain": t_rain}


# ================================================================ effects
def sfx():
    out = {}

    def swish(d=0.08, lo=1500, hi=7000, g=0.5, seed=0, curve=2.0):
        n = ns(d); t = tt(n)
        e = (t / d) ** 0.4 * (1 - t / d) ** curve
        return bp(nz(n, rng(f"sw{seed}")), lo, hi) * e * g

    def tick(f=2600, d=0.03, g=0.5, seed=0):
        n = ns(d); t = tt(n)
        return (bp(nz(n, rng(f"tk{seed}")), f * 0.6, f * 1.6) * np.exp(-t / 0.004) + np.sin(2 * np.pi * f * 0.45 * t) * np.exp(-t / 0.006) * 0.3) * g

    def thud(d=0.12, g=0.6, f=180, seed=0):
        n = ns(d); t = tt(n)
        return (lp(nz(n, rng(f"th{seed}")), 400) * np.exp(-t / 0.02) * 0.8 + np.sin(2 * np.pi * f * t) * np.exp(-t / 0.03)) * g

    def mix(total, parts):
        y = np.zeros(ns(total))
        for x, at, g in parts:
            i = ns(at); k = min(len(x), len(y) - i)
            if k > 0: y[i:i + k] += x[:k] * g
        return y

    def chime(notes, inst=vibes, gap=0.07, d=0.4, g=0.5, vel=0.8):
        tot = gap * len(notes) + d + 1.5
        return mix(tot, [(inst(m, d, vel), i * gap, g) for i, m in enumerate(notes)])

    # shuffle: a riffle (cards flicking, speeding up) then the bridge and a square-up tap
    parts = []
    tpos = 0.0
    for i in range(46):
        tpos += 0.028 - 0.012 * (i / 46)
        parts.append((tick(2400 + (i % 5) * 300, 0.02, 0.32, i), tpos, 1.0))
    parts.append((swish(0.35, 900, 5000, 0.6, 3, 1.2), tpos + 0.05, 1.0))
    parts.append((thud(0.1, 0.5, 210, 2), tpos + 0.42, 1.0))
    parts.append((tick(1800, 0.03, 0.45, 99), tpos + 0.43, 1.0))
    out["shuffle"] = mix(tpos + 0.7, parts)
    out["deal"] = mix(0.16, [(swish(0.07, 1800, 8000, 0.55, 1), 0, 1), (tick(2900, 0.03, 0.35, 2), 0.06, 1)])
    out["flip"] = mix(0.16, [(swish(0.05, 2500, 9000, 0.5, 4), 0, 1), (tick(3300, 0.02, 0.4, 5), 0.045, 1), (tick(2300, 0.02, 0.25, 6), 0.075, 1)])
    out["pick"] = mix(0.2, [(swish(0.11, 1200, 6500, 0.55, 7, 1.0), 0, 1), (tick(3000, 0.02, 0.25, 8), 0.1, 1)])
    out["slide"] = mix(0.3, [(lp(swish(0.22, 400, 4000, 0.6, 9, 1.4), 3000), 0, 1)])
    out["drop"] = mix(0.22, [(swish(0.06, 1500, 7000, 0.45, 10), 0, 1), (thud(0.1, 0.35, 240, 11), 0.05, 1), (tick(2400, 0.03, 0.4, 12), 0.05, 1)])
    out["select"] = mix(0.08, [(tick(3400, 0.03, 0.35, 13), 0, 1)])
    out["snap"] = mix(1.2, [(tick(2800, 0.03, 0.4, 14), 0, 1), (tick(2600, 0.03, 0.35, 15), 0.06, 1), (chime([79, 86], vibes, 0.07, 0.35, 0.45), 0.08, 1)])
    out["layoff"] = mix(1.0, [(swish(0.06, 1500, 7000, 0.45, 16), 0, 1), (tick(2600, 0.03, 0.4, 17), 0.05, 1), (chime([84], vibes, 0.05, 0.3, 0.3), 0.06, 1)])
    # knock: two knuckle raps on the wooden rail
    def rap(seed):
        n = ns(0.18); t = tt(n)
        return (bp(nz(n, rng(f"rap{seed}")), 300, 1800) * np.exp(-t / 0.012) * 0.9 + np.sin(2 * np.pi * 135 * t) * np.exp(-t / 0.05) * 0.8 + np.sin(2 * np.pi * 420 * t) * np.exp(-t / 0.02) * 0.3)
    out["knock"] = mix(0.5, [(rap(1), 0, 1), (rap(2), 0.15, 0.9)])
    # gin: a lounge fanfare — vibes run into a big major-9 chord with muted brass
    gin = mix(2.6, [(chime([65, 69, 72, 76, 79, 84], vibes, 0.055, 0.35, 0.55, 0.9), 0, 1)]
              + [(horn(m, 1.1, 0.9, "harmon"), 0.36, 0.42) for m in (65, 69, 72, 76)]
              + [(piano(m, 1.5, 0.8), 0.36, 0.45) for m in (41, 53, 60, 64, 67, 69)])
    out["gin"] = gin
    big = mix(3.2, [(chime([60, 64, 67, 71, 74, 76, 79, 83, 86], vibes, 0.05, 0.3, 0.55, 0.9), 0, 1)]
              + [(horn(m, 1.6, 0.95, "harmon"), 0.48, 0.45) for m in (64, 67, 71, 74, 79)]
              + [(piano(m, 2.0, 0.85), 0.48, 0.45) for m in (36, 48, 55, 59, 62, 64, 67)]
              + [(ride(True), 0.48, 0.6)])
    out["biggin"] = big
    # undercut: a sly turn-around stab
    out["undercut"] = mix(1.8, [(horn(m, 0.16, 0.9, "harmon"), i * 0.13, 0.45) for i, m in enumerate((72, 70, 67))]
                       + [(piano(m, 0.9, 0.85), 0.42, 0.45) for m in (43, 53, 58, 61, 66)] + [(horn(m, 0.8, 0.8, "sax"), 0.42, 0.35) for m in (58, 61, 66)])
    out["win"] = mix(1.6, [(chime([72, 76, 79, 84], vibes, 0.08, 0.4, 0.55), 0, 1), (piano(48, 1.0, 0.7), 0.32, 0.35), (piano(64, 1.0, 0.6), 0.32, 0.3), (piano(71, 1.0, 0.6), 0.32, 0.3)])
    out["lose"] = mix(1.5, [(piano(m, 0.7, 0.6), i * 0.2, 0.5) for i, m in enumerate((67, 63, 60))] + [(piano(m, 1.0, 0.55), 0.4, 0.3) for m in (44, 56, 60, 63)])
    out["match"] = mix(3.6, [(chime([60, 64, 67, 72, 76, 79, 84, 88], piano, 0.06, 0.35, 0.5, 0.85), 0, 1)]
                       + [(horn(m, 1.8, 0.9, "sax"), 0.5, 0.35) for m in (60, 64, 67, 71)] + [(horn(m, 1.8, 0.9, "harmon"), 0.5, 0.35) for m in (74, 79)]
                       + [(piano(m, 2.4, 0.85), 0.5, 0.4) for m in (36, 48, 55, 59, 62, 64)] + [(ride(True), 0.5, 0.7), (brush_sweep(1.2, 1), 0.1, 1.0)])
    out["matchlose"] = mix(2.4, [(piano(m, 0.9, 0.6), i * 0.25, 0.45) for i, m in enumerate((70, 67, 65, 62))] + [(piano(m, 1.6, 0.55), 0.8, 0.35) for m in (39, 51, 55, 58, 62)])
    out["click"] = mix(0.1, [(tick(2000, 0.03, 0.4, 20), 0, 1), (vibes(91, 0.05, 0.4, False)[:ns(0.08)], 0, 0.15)])
    out["coin"] = chime([88, 95], vibes, 0.08, 0.25, 0.55, 0.9)
    out["deny"] = mix(0.35, [(thud(0.2, 0.5, 110, 21), 0, 1), (piano(40, 0.15, 0.5), 0, 0.4)])
    out["hint"] = chime([79, 83, 86], vibes, 0.08, 0.3, 0.45)
    out["turn"] = chime([81], vibes, 0.05, 0.4, 0.35, 0.7)
    out["dead"] = mix(1.4, [(vibes(m, 0.4, 0.6), i * 0.22, 0.45) for i, m in enumerate((72, 71))] + [(piano(m, 0.8, 0.5), 0.44, 0.3) for m in (53, 60, 64)])
    for k, y in out.items():
        y = fade(np.asarray(y, dtype=np.float64), 0.0005, 0.03)
        write_wav(f"sfx_gin_{k}", np.stack([y, y]), peak=0.85 if k not in ("select", "click", "deal", "turn") else 0.6)
        META["sfx"].append(k)
        print("sfx", k, flush=True)


if __name__ == "__main__":
    import time
    t0 = time.time()
    if not ONLY or "sfx" in ONLY: sfx()
    for k, fn in TRACKS.items():
        if ONLY and k not in ONLY and "music" not in ONLY: continue
        fn()
    with open(os.path.join(OUT, "manifest_gin.json"), "w") as fh: json.dump(META, fh, indent=1)
    for k, v in META["music"].items(): print(f'  "a:gin_{k}": {{ loop: {v["loop"]} }},')
    print("done in %.1fs" % (time.time() - t0))
