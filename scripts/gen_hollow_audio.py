"""Hollowmere Grand sound effects: original synth sounds made from oscillators, filtered noise, bell partials and
stick-slip friction — the menu taps and stings, footsteps on wood, stone and carpet, doors (creaking open, shutting,
slamming, rattling locked, unlocking, the lift refusing), pickups (master keys jingling, torn guest-book pages,
fuses, the power coming back, luggage tags, the front-desk bell, a crackling gramophone, flash bulbs, heart lockets,
silver coins), drawers searched, found and empty, hiding in and leaving a wardrobe, the haunts (the Concierge's
breath, growl and shriek, a whisper, the mannequins' wooden joints, the Drowned's wet crawl and gurgling shriek),
being seen (a horror stinger), caught (a scream of strings and a hit), the camera (the flash pop, the flash charging
back up, a haunt blinded, a photo of an anomaly), the lift (its two-tone bell and its doors), the lights going out and
back on, thunder, a clock, drips, creaks, dawn, win and fail stings, the lift panel's keys, right and wrong codes, the
Spirit Lens (a sweep of glassy shimmer), running out of breath, the Haunting boss sting and something waking.
The music is played live in the browser (src/hollow/music.ts), so there are no music files.

usage: python scripts/gen_hollow_audio.py [out=public/audio/arcade]   (needs numpy and ffmpeg)
  Files: sfx_hollow_<name>.mp3
"""
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_honk_audio import SR, at, echo, env, highpass, lowpass, mix, noise, osc, sweep, t_  # noqa: E402
from gen_codefall_audio import blip, boom, braam, chord, mtof, riser, whoosh  # noqa: E402

rng = np.random.default_rng(20261217)


def chime(m, d=0.8, vol=1.0, bright=1.0):
    """a bell: a few inharmonic partials ringing down"""
    f = mtof(m)
    parts = [osc(f * r, d) * env(d, decay=d * (0.35 / (1 + i * 0.7))) * (a * (bright if i else 1)) for i, (r, a) in enumerate([(1, 0.7), (2.0, 0.3), (2.76, 0.18), (5.4, 0.08)])]
    return mix(*parts) * vol


def band(x, lo, hi):
    return highpass(lowpass(x, hi), lo)


def reverb(x, size=0.6, wet=0.45):
    """a cheap room: a few spread echoes, darkened"""
    out = np.concatenate([x, np.zeros(int(SR * size * 1.6))])
    for dl, g in [(0.031, 0.5), (0.047, 0.42), (0.071, 0.36), (0.113, 0.3), (0.167, 0.22), (0.239, 0.16), (0.331, 0.11), (0.449, 0.07)]:
        i = int(SR * dl * size / 0.45)
        out[i: i + len(x)] += lowpass(x, 2600) * g * wet
    return out


def creak(d, f0=180, f1=120, vol=1.0, rough=0.7):
    """old wood: a saw tone whose pitch wanders, chopped by stick-slip pulses"""
    t = t_(d)
    f = sweep(f0, f1, d) * (1 + 0.06 * np.sin(2 * np.pi * 1.7 * t) + 0.03 * np.sin(2 * np.pi * 5.3 * t))
    x = osc(f, d, "saw")
    rate = 28 + 18 * np.sin(2 * np.pi * 0.9 * t)
    ph = np.cumsum(rate) / SR
    pulses = (np.sin(2 * np.pi * ph) > 0.2).astype(float) * rough + (1 - rough)
    pulses = lowpass(pulses, 300)
    return band(x * pulses, 300, 2600) * env(d, a=0.04, decay=None, release=0.12) * vol


def thump(d=0.25, f=90, vol=1.0, click=0.3):
    return mix(osc(sweep(f, f * 0.5, d), d) * env(d, decay=d * 0.25) * vol, band(noise(0.03), 1200, 5000) * env(0.03, decay=0.008) * click * vol)


def step(kind, vol=1.0):
    d = 0.22
    if kind == "wood":
        return mix(thump(0.18, 110, 0.7, 0.15), band(noise(d), 300, 1800) * env(d, decay=0.03) * 0.5, at(d, creak(0.12, 260, 220, 0.12, 0.9), 0.04)) * vol
    if kind == "stone":
        return mix(thump(0.12, 160, 0.5, 0.5), band(noise(d), 1500, 7000) * env(d, decay=0.015) * 0.6) * vol
    return mix(thump(0.16, 80, 0.5, 0.05), lowpass(noise(d), 700) * env(d, a=0.01, decay=0.04) * 0.6) * vol


def breath(d, inhale=True, vol=0.6, low=500, high=2600):
    k = int(SR * d)
    shape = np.sin(np.linspace(0, np.pi, k)) ** (1.5 if inhale else 0.8)
    return band(noise(d), low, high) * shape * vol


def growl(d, f=55, vol=1.0):
    """a throat: low saw with a jittering pitch, rasped by noise, through a wobbly low-pass"""
    t = t_(d)
    jit = lowpass(rng.uniform(-1, 1, len(t)), 30) * 6
    x = osc(f * (1 + 0.05 * np.sin(2 * np.pi * 7 * t)) * (1 + jit * 0.02), d, "saw")
    rasp = band(noise(d), 200, 1400) * (0.5 + 0.5 * np.sin(2 * np.pi * 23 * t))
    return lowpass(mix(x * 0.8, rasp * 0.7), 900) * env(d, a=0.12, decay=d * 0.7, release=0.25) * vol


def shriek(d, f0=900, f1=1400, vol=1.0):
    """an inhuman scream: detuned saws sliding up with fast vibrato and a hiss"""
    t = t_(d)
    vib = 1 + 0.035 * np.sin(2 * np.pi * 11 * t)
    f = sweep(f0, f1, d) * vib
    x = mix(osc(f, d, "saw"), osc(f * 1.013, d, "saw"), osc(f * 0.5, d, "saw") * 0.5, osc(f * 2.01, d, "saw") * 0.25)
    return mix(band(x, 400, 5000), band(noise(d), 2000, 8000) * 0.35) * env(d, a=0.03, decay=d * 0.6, release=0.2) * vol


def strings_hit(d=1.2, vol=1.0, top=88):
    """the horror strings: a cluster screeching high over a low hit"""
    t = t_(d)
    ms = [top, top + 1, top - 1, top + 2, top - 3]
    x = mix(*[osc(mtof(m) * (1 + 0.012 * np.sin(2 * np.pi * (6 + i) * t)), d, "saw") for i, m in enumerate(ms)])
    return mix(band(x, 800, 7000) * env(d, a=0.01, decay=d * 0.45) * 0.45, boom(min(d, 0.9), 70, 28, 0.9)) * vol


def clack(vol=1.0, f=2400):
    d = 0.09
    return mix(osc(f, d) * env(d, decay=0.012) * 0.5, osc(f * 1.62, d) * env(d, decay=0.008) * 0.3, band(noise(d), 2500, 9000) * env(d, decay=0.006) * 0.6) * vol


def jingle(n=5, d=0.5, vol=0.6):
    return mix(*[at(d, chime(float(rng.uniform(90, 100)), 0.25, float(rng.uniform(0.4, 1)), 1.6), float(rng.uniform(0, d * 0.5))) for _ in range(n)]) * vol


def paper(d=0.3, vol=0.6):
    k = int(SR * d)
    grains = noise(d) * (rng.uniform(0, 1, k) > 0.88)
    return band(grains, 1500, 8000) * np.sin(np.linspace(0, np.pi, k)) * vol


def musicbox(ms, step_t=0.22, vol=0.6):
    d = step_t * len(ms) + 1.0
    return mix(*[at(d, chime(m, 1.0, 0.6, 1.8), i * step_t) for i, m in enumerate(ms)]) * vol


def shimmer(d=1.0, lo=2000, hi=7000, n=18, vol=0.4):
    return mix(*[at(d, osc(float(rng.uniform(lo, hi)), 0.3) * env(0.3, a=0.05, decay=0.1) * float(rng.uniform(0.3, 1)), float(rng.uniform(0, d * 0.7))) for _ in range(n)]) * vol


def buzz(d, f=100, vol=0.5):
    t = t_(d)
    x = np.sign(np.sin(2 * np.pi * f * t)) * 0.5 + osc(f * 2, d, "saw") * 0.3
    return band(x, 200, 3000) * vol


def ding(m=79, vol=0.8):
    """the lift's two-tone bell"""
    return reverb(mix(chime(m, 1.4, vol, 1.3), at(1.6, chime(m - 4, 1.4, vol * 0.85, 1.3), 0.32)), 0.7, 0.45)


def shutter(vol=0.7):
    """an old camera's shutter: two quick mechanical clicks"""
    return mix(clack(vol, 2600), at(0.2, clack(vol * 0.8, 1900), 0.045), at(0.2, band(noise(0.05), 2500, 9000) * env(0.05, decay=0.015) * vol * 0.5, 0.0))


def gurgle(d, vol=0.6):
    """water in a throat: bubbling low-passed noise with a wobbling pitch"""
    t = t_(d)
    bub = (np.sin(2 * np.pi * (9 + 5 * np.sin(2 * np.pi * 1.3 * t)) * t) > 0.6).astype(float)
    return lowpass(noise(d) * lowpass(bub, 60), 700) * env(d, a=0.05, decay=d * 0.5) * vol * 2.2


def fx():
    S = {}
    # menus and flow
    S["tap"] = mix(clack(0.5, 1800), lowpass(noise(0.03), 2000) * env(0.03, decay=0.008) * 0.2)
    S["select"] = reverb(mix(chime(72, 0.5, 0.5), at(0.7, chime(79, 0.5, 0.45), 0.08)), 0.5, 0.4)
    S["buy"] = reverb(mix(jingle(4, 0.4, 0.5), chime(84, 0.8, 0.5), at(1.0, chime(91, 0.8, 0.4), 0.12)), 0.6, 0.4)
    S["count"] = reverb(chime(64, 0.6, 0.7), 0.6)
    d = 3.0
    S["start"] = reverb(mix(riser(1.4, 200, 3000, 0.25), at(d, braam(33, 1.6, 0.6), 1.3), at(d, strings_hit(1.4, 0.35, 81), 1.3), at(d, ding(81, 0.5), 1.35)), 0.9, 0.5)
    d = 2.6
    S["next"] = reverb(mix(ding(83, 0.55), at(d, braam(36, 1.4, 0.5), 0.9), at(d, chime(69, 1.4, 0.45), 0.95), at(d, chime(76, 1.2, 0.3), 1.05)), 0.9, 0.5)
    # steps
    S["step_wood"] = step("wood")
    S["step_stone"] = step("stone")
    S["step_soft"] = step("soft")
    # doors
    S["door_open"] = reverb(mix(creak(0.9, 210, 140, 0.9), at(1.0, thump(0.1, 200, 0.2, 0.4), 0.0)), 0.5, 0.35)
    S["door_close"] = reverb(mix(creak(0.35, 160, 190, 0.5), at(0.6, thump(0.3, 75, 1.0, 0.5), 0.3), at(0.7, clack(0.4, 1500), 0.32)), 0.6, 0.4)
    S["door_bang"] = reverb(mix(thump(0.6, 60, 1.0, 0.9), boom(0.7, 80, 30, 0.7), at(0.8, clack(0.5, 1300), 0.02), band(noise(0.4), 300, 3000) * env(0.4, decay=0.06) * 0.6), 0.9, 0.55)
    S["door_locked"] = reverb(mix(*[at(0.6, mix(clack(0.7, 1100), thump(0.06, 180, 0.4, 0.6)), i * 0.11 + float(rng.uniform(0, 0.02))) for i in range(4)]), 0.4, 0.3)
    S["unlock"] = reverb(mix(clack(0.6, 1600), at(0.6, clack(0.8, 900), 0.12), at(0.6, thump(0.1, 220, 0.4, 0.4), 0.14), at(0.9, chime(79, 0.6, 0.35), 0.18)), 0.5, 0.35)
    S["sealed"] = reverb(mix(thump(0.3, 70, 0.8, 0.4), at(0.8, buzz(0.35, 55, 0.3) * env(0.35, a=0.02, decay=0.2), 0.05), at(0.8, chime(50, 0.7, 0.4, 0.5), 0.02)), 0.6, 0.4)
    # pickups
    S["key"] = reverb(mix(jingle(6, 0.5, 0.6), at(0.9, chime(81, 0.8, 0.5), 0.1), at(0.9, chime(88, 0.7, 0.35), 0.2)), 0.6, 0.45)
    S["note"] = reverb(mix(paper(0.35, 0.8), at(0.9, chime(76, 0.7, 0.4), 0.15)), 0.5, 0.35)
    S["fuse"] = mix(clack(0.6, 1900), at(0.5, buzz(0.25, 120, 0.25) * env(0.25, decay=0.08), 0.03), at(0.6, chime(84, 0.4, 0.3), 0.06))
    S["fuse_in"] = reverb(mix(thump(0.12, 160, 0.6, 0.8), at(0.8, buzz(0.5, 60, 0.4) * env(0.5, a=0.01, decay=0.2), 0.05), at(0.8, band(noise(0.08), 3000, 9000) * env(0.08, decay=0.02) * 0.6, 0.04)), 0.5, 0.3)
    d = 2.2
    S["power"] = reverb(mix(thump(0.2, 70, 0.9, 0.8), at(d, buzz(1.6, 60, 0.35) * np.linspace(0.2, 1, int(SR * 1.6)) * env(1.6, a=0.3, decay=None, release=0.5), 0.1), at(d, osc(sweep(60, 120, 1.2), 1.2) * env(1.2, a=0.6, release=0.4) * 0.4, 0.2), at(d, chord([57, 64, 69], 1.2, "saw", 1800, 0.25), 0.9)), 0.8, 0.4)
    S["candle"] = reverb(mix(whoosh(0.8, 3000, 300, 0.4), at(1.0, chime(74, 0.7, 0.35), 0.1)), 0.8, 0.5)
    S["mask"] = reverb(mix(paper(0.25, 0.7), at(0.8, chime(86, 0.7, 0.4, 2.0), 0.08), at(0.8, chime(81, 0.6, 0.25, 2.0), 0.16)), 0.6, 0.45)
    S["mask_in"] = reverb(mix(chime(91, 1.6, 0.8, 1.6), at(1.4, braam(45, 1.0, 0.35), 0.1), at(1.4, chime(69, 1.1, 0.4), 0.12)), 0.8, 0.5)
    crackle = mix(*[at(1.8, clack(float(rng.uniform(0.05, 0.2)), float(rng.uniform(3000, 7000))), float(rng.uniform(0, 1.7))) for _ in range(24)])
    S["musicbox"] = reverb(mix(lowpass(musicbox([72, 76, 79, 77, 76, 74, 76, 79], 0.2, 0.7), 2600), crackle), 0.7, 0.45)
    S["battery"] = mix(clack(0.5, 2600), at(0.5, osc(sweep(800, 2600, 0.25), 0.25, "tri") * env(0.25, a=0.02, decay=0.12) * 0.25, 0.05), at(0.6, chime(91, 0.4, 0.3, 1.8), 0.15))
    S["heart"] = reverb(mix(thump(0.18, 70, 0.8, 0.0), at(0.6, thump(0.18, 66, 0.6, 0.0), 0.2), at(1.0, chime(76, 0.8, 0.4), 0.05), at(1.0, chime(83, 0.8, 0.35), 0.15)), 0.6, 0.4)
    S["shard"] = mix(clack(0.5, 4200), at(0.5, chime(96, 0.4, 0.5, 1.8), 0.02), at(0.5, chime(100, 0.3, 0.25, 1.8), 0.07))
    # searching and hiding
    S["search"] = mix(*[at(0.55, band(noise(0.08), 400, 3000) * env(0.08, a=0.01, decay=0.03) * float(rng.uniform(0.4, 0.9)), i * 0.09) for i in range(5)], at(0.55, creak(0.3, 320, 280, 0.25), 0.1))
    S["found"] = reverb(mix(clack(0.4, 1500), at(0.8, chime(83, 0.6, 0.45), 0.05)), 0.5, 0.35)
    S["empty"] = mix(thump(0.12, 140, 0.4, 0.3), at(0.4, thump(0.1, 120, 0.3, 0.2), 0.12))
    S["hide"] = reverb(mix(creak(0.4, 260, 200, 0.5), at(0.8, thump(0.2, 90, 0.7, 0.4), 0.35), at(0.8, band(noise(0.3), 300, 2000) * env(0.3, decay=0.1) * 0.4, 0.0)), 0.3, 0.3)
    S["unhide"] = reverb(mix(creak(0.45, 200, 260, 0.5), at(0.6, band(noise(0.25), 300, 2000) * env(0.25, decay=0.1) * 0.4, 0.1)), 0.4, 0.3)
    # the hunters
    S["seen"] = reverb(shriek(0.9, 700, 1100, 0.9), 0.9, 0.5)
    S["heard"] = reverb(mix(breath(0.6, True, 0.5, 300, 1500), at(1.0, growl(0.5, 60, 0.6), 0.4)), 0.8, 0.45)
    S["lost"] = reverb(mix(growl(1.0, 48, 0.6), at(1.4, breath(0.8, False, 0.4, 250, 1200), 0.6)), 0.9, 0.5)
    S["glimpse"] = reverb(mix(breath(0.5, True, 0.6, 400, 2200), at(0.9, osc(sweep(300, 240, 0.4), 0.4, "saw") * env(0.4, a=0.05, decay=0.2) * 0.15, 0.3)), 0.8, 0.45)
    S["growl"] = reverb(growl(1.3, 52, 1.0), 0.9, 0.45)
    S["shriek"] = reverb(shriek(1.2, 1000, 1600, 1.0), 1.0, 0.55)
    S["whisper"] = reverb(mix(*[at(1.4, breath(float(rng.uniform(0.15, 0.3)), True, float(rng.uniform(0.3, 0.6)), 1800, 7000), i * 0.2 + float(rng.uniform(0, 0.08))) for i in range(5)]), 1.0, 0.6)
    S["doll_clack"] = reverb(mix(clack(0.8, 1300), at(0.4, creak(0.18, 420, 380, 0.4, 0.9), 0.03), at(0.3, clack(0.5, 1700), 0.12)), 0.6, 0.4)
    S["doll_giggle"] = reverb(mix(creak(0.7, 330, 260, 0.6, 0.95), at(1.0, breath(0.4, False, 0.35, 1500, 6000), 0.3)), 0.9, 0.55)
    S["crawler_skitter"] = reverb(mix(*[at(0.9, band(noise(0.06), 200, 1400) * env(0.06, a=0.005, decay=0.02) * float(rng.uniform(0.5, 1.0)), i * 0.07 + float(rng.uniform(0, 0.03))) for i in range(11)], at(1.0, gurgle(0.8, 0.4), 0.1)), 0.6, 0.35)
    S["crawler_shriek"] = reverb(mix(lowpass(shriek(0.9, 900, 1500, 0.8), 2400), at(1.2, gurgle(1.0, 0.7), 0.0)), 0.9, 0.5)
    d = 2.2
    S["caught"] = reverb(mix(strings_hit(1.6, 1.0, 90), shriek(1.0, 1300, 900, 0.6), at(d, boom(1.2, 60, 22, 0.8), 0.05)), 1.0, 0.5)
    S["sting"] = reverb(mix(strings_hit(1.3, 0.9, 86), at(1.3, osc(sweep(80, 40, 1.0), 1.0, "saw") * env(1.0, decay=0.4) * 0.3, 0.0)), 1.0, 0.5)
    # the house
    S["lights_out"] = reverb(mix(buzz(0.3, 60, 0.5) * env(0.3, decay=0.12), at(1.6, thump(0.4, 50, 1.0, 0.3), 0.15), at(1.6, osc(sweep(400, 40, 1.2), 1.2, "saw") * env(1.2, decay=0.4) * 0.25, 0.15)), 1.0, 0.5)
    S["lights_on"] = reverb(mix(clack(0.5, 1200), at(1.2, buzz(1.0, 60, 0.3) * env(1.0, a=0.05, decay=0.3), 0.04)), 0.6, 0.35)
    rum = lowpass(noise(3.2), 160) * env(3.2, a=0.05, decay=1.1) * 1.6
    S["thunder"] = mix(band(noise(0.18), 1200, 6000) * env(0.18, decay=0.05) * 0.5, at(3.4, rum, 0.08), at(3.4, lowpass(noise(1.0), 400) * env(1.0, decay=0.3) * 0.8, 0.12))
    S["clock"] = reverb(mix(*[at(1.2, clack(0.6 if i % 2 == 0 else 0.4, 1700 if i % 2 == 0 else 1400), i * 0.5) for i in range(3)]), 0.7, 0.45)
    S["drip"] = reverb(osc(sweep(1300, 2400, 0.06), 0.06) * env(0.06, a=0.002, decay=0.02) * 0.6, 0.9, 0.6)
    S["creak"] = reverb(creak(1.1, 140, 100, 0.8, 0.8), 0.9, 0.45)
    d = 3.0
    S["dawn"] = reverb(mix(chord([60, 67, 72, 76], 2.6, "saw", 2200, 0.25) * env(2.6, a=0.8, decay=None, release=1.0), *[at(d, chime(m, 1.4, 0.4), 0.5 + i * 0.25) for i, m in enumerate([72, 76, 79, 84])], at(d, shimmer(2.0, 3000, 8000, 16, 0.25), 0.8)), 1.0, 0.45)
    d = 3.0
    hum = lowpass(osc(sweep(55, 70, 2.6), 2.6, "saw"), 300) * env(2.6, a=0.6, decay=None, release=0.6) * 0.35
    S["escape"] = reverb(mix(at(d, hum, 0.2), at(d, chord([57, 64, 69, 72], 1.8, "saw", 2400, 0.3), 1.0), at(d, chime(81, 1.4, 0.45), 1.1), at(d, chime(88, 1.2, 0.3), 1.3)), 1.0, 0.5)
    d = 2.6
    S["win"] = reverb(mix(*[at(d, chime(m, 1.2, 0.5), i * 0.16) for i, m in enumerate([69, 72, 76, 81, 84])], at(d, chord([57, 64, 69], 1.6, "saw", 2400, 0.3), 0.6)), 1.0, 0.45)
    d = 3.0
    S["fail"] = reverb(mix(strings_hit(1.2, 0.6, 76), at(d, braam(29, 2.0, 0.7), 0.4), at(d, chime(45, 2.0, 0.5, 0.5), 0.45), at(d, chime(44, 2.0, 0.4, 0.5), 0.5)), 1.0, 0.5)
    S["code_ok"] = reverb(mix(clack(0.7, 900), at(1.2, thump(0.2, 120, 0.6, 0.6), 0.1), at(1.2, chime(76, 0.9, 0.4), 0.2), at(1.2, chime(83, 0.9, 0.35), 0.32)), 0.6, 0.4)
    S["code_bad"] = reverb(mix(buzz(0.5, 70, 0.55) * env(0.5, a=0.005, decay=0.25), at(0.8, clack(0.8, 800), 0.0), at(0.8, chime(46, 0.6, 0.5, 0.4), 0.02)), 0.7, 0.45)
    S["keypad"] = mix(clack(0.6, 1600), thump(0.05, 260, 0.25, 0.2))
    d = 1.6
    S["sense"] = reverb(mix(shimmer(1.2, 1500, 6000, 22, 0.45), osc(sweep(200, 800, 1.0), 1.0, "tri") * env(1.0, a=0.3, decay=None, release=0.5) * 0.15, at(d, chime(79, 1.0, 0.35, 2.0), 0.1)), 1.0, 0.55)
    S["tired"] = mix(breath(0.45, True, 0.7, 400, 2600), at(1.2, breath(0.55, False, 0.6, 300, 2000), 0.5))
    S["battery_low"] = mix(*[at(0.6, blip(83, 0.08, "tri", 0.4), i * 0.18) for i in range(3)])
    S["light_on"] = mix(clack(0.6, 1300), at(0.3, band(noise(0.1), 2000, 7000) * env(0.1, decay=0.03) * 0.3, 0.01))
    S["light_off"] = mix(clack(0.6, 1000), at(0.4, osc(sweep(600, 200, 0.2), 0.2, "tri") * env(0.2, decay=0.08) * 0.2, 0.02))
    d = 2.4
    S["seal_open"] = reverb(mix(thump(0.4, 55, 1.0, 0.4), at(d, creak(1.2, 110, 80, 0.6, 0.9), 0.2), at(d, chime(69, 1.6, 0.5), 0.3), at(d, chime(76, 1.4, 0.4), 0.5), at(d, shimmer(1.4, 3000, 8000, 12, 0.25), 0.4)), 1.0, 0.5)
    d = 3.2
    S["boss"] = reverb(mix(chime(91, 1.2, 0.6, 1.6), at(1.2, chime(91, 1.2, 0.5, 1.6), 0.35), at(d, braam(28, 2.0, 0.8), 1.0), at(d, strings_hit(1.6, 0.5, 83), 1.0), at(d, growl(1.4, 45, 0.5), 1.2)), 1.0, 0.55)
    S["wake"] = reverb(mix(breath(0.9, True, 0.6, 250, 1400), at(2.0, growl(1.0, 50, 0.7), 0.6), at(2.0, creak(0.6, 120, 90, 0.4), 1.0)), 1.0, 0.5)
    # the camera
    d = 0.9
    S["flash"] = mix(shutter(0.8), at(d, band(noise(0.25), 1500, 9000) * env(0.25, a=0.002, decay=0.07) * 0.9, 0.03), at(d, thump(0.12, 120, 0.5, 0.9), 0.03), at(d, osc(sweep(5000, 9000, 0.6), 0.6) * env(0.6, a=0.02, decay=0.2) * 0.08, 0.08))
    S["flash_ready"] = mix(osc(sweep(900, 4200, 0.35), 0.35, "tri") * env(0.35, a=0.2, decay=None, release=0.05) * 0.25, at(0.6, clack(0.5, 3200), 0.36), at(0.7, chime(93, 0.35, 0.2, 1.8), 0.37))
    S["stun"] = reverb(mix(osc(sweep(900, 260, 0.8), 0.8, "saw") * env(0.8, a=0.01, decay=0.35) * 0.25, band(noise(0.7), 600, 4000) * env(0.7, a=0.01, decay=0.3) * 0.4, at(1.2, breath(0.5, False, 0.4, 300, 1800), 0.3)), 0.9, 0.55)
    S["photo"] = reverb(mix(shutter(0.7), at(1.4, shimmer(1.0, 2500, 8000, 14, 0.35), 0.1), at(1.4, chime(84, 1.0, 0.4, 1.6), 0.15), at(1.4, osc(sweep(300, 120, 0.9), 0.9, "tri") * env(0.9, a=0.05, decay=0.4) * 0.2, 0.1)), 0.9, 0.5)
    S["lift_ding"] = ding(79, 0.85)
    rumble = lowpass(noise(1.0), 260) * env(1.0, a=0.15, decay=None, release=0.2) * 0.9
    S["lift_doors"] = reverb(mix(rumble, osc(sweep(90, 70, 1.0), 1.0, "saw") * env(1.0, a=0.1, decay=None, release=0.2) * 0.1, at(1.4, thump(0.3, 70, 0.9, 0.5), 0.95), at(1.4, clack(0.5, 1100), 0.97)), 0.6, 0.4)
    return S


def write(name, x, out):
    x = np.asarray(x, dtype=float)
    peak = np.max(np.abs(x)) or 1.0
    x = x / peak * 0.89
    fade = min(len(x), int(SR * 0.01))
    x[-fade:] *= np.linspace(1, 0, fade)
    with tempfile.TemporaryDirectory() as tmp:
        wav = os.path.join(tmp, name + ".wav")
        with wave.open(wav, "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
            w.writeframes((x * 32767).astype("<i2").tobytes())
        mp3 = os.path.join(out, f"sfx_hollow_{name}.mp3")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-ac", "1", "-ar", "44100", "-b:a", "96k", mp3], check=True)
    return mp3


if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "audio", "arcade")
    os.makedirs(out, exist_ok=True)
    names = []
    for k, v in fx().items():
        write(k, v, out)
        names.append(k)
    print(len(names), "sounds:", " ".join(names))
