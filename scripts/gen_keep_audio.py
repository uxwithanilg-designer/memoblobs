"""Ashkeep sound effects: original synth sounds made from oscillators, filtered noise, bell partials, struck-metal
partials and stick-slip friction — the menu taps (a wooden knock, a low bell, a purse of coins), footsteps on
flagstones, planks and packed earth, plank doors (an iron latch, a long creak, a slam, a padlock rattling, a key
turning), pickups (old keys on a ring, rune scrolls of parchment, iron cogs, the winch ratcheting and the torches
roaring back, a brazier catching, relics ringing, the silver bell's tune, oil glugging into the lantern, a potion's
cork, gold crowns), chests and crates searched, found and empty, hiding in an armoire, the hunters (the Gaoler's
breath, growl and roar, whispering voices, the Hollow Knights' clanking and grinding armour, the Gnawer's claws and
squeal), being seen and caught (strings and a hit), the torches dying and flaring, chains, drips, beams creaking,
the bell tolling, the portcullis grinding up for the escape, win and fail stings, rune stones turning, the seal
breaking or refusing, SENSE, running out of breath, the lantern sputtering and its shutter, the traps (a grate
rattling, spikes shooting up, a blade's whoosh, a plate's click, darts, a gate rattling, slamming and grinding up),
getting hurt, the flare's burst of fire and a creature recoiling from it, the Warden's toll and something waking.
The music is played live in the browser (src/keep/music.ts), so there are no music files.

usage: python scripts/gen_keep_audio.py [out=public/audio/arcade]   (needs numpy and ffmpeg)
  Files: sfx_keep_<name>.mp3
"""
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_honk_audio import SR, at, env, highpass, lowpass, mix, noise, osc, sweep, t_  # noqa: E402
from gen_codefall_audio import blip, boom, braam, chord, mtof, riser, whoosh  # noqa: E402
from gen_hum_audio import band, breath, chime, clack, creak, growl, paper, reverb, shimmer, shriek, strings_hit, thump  # noqa: E402

rng = np.random.default_rng(20261216)


def hall(x, size=0.9, wet=0.5):
    """a big stone hall: the cheap room twice, longer"""
    return reverb(reverb(x, size, wet), size * 1.4, wet * 0.5)


def iron(d=0.6, f=300, vol=0.7, bright=1.0):
    """struck iron: inharmonic partials ringing down, the high ones fast"""
    return mix(*[osc(f * r, d) * env(d, decay=d * k) * a * (bright if i else 1) for i, (r, a, k) in enumerate([(1, 0.5, 0.3), (2.17, 0.32, 0.2), (3.41, 0.22, 0.13), (4.93, 0.14, 0.08), (6.8, 0.08, 0.05)])]) * vol


def toll(m, d=3.0, vol=1.0):
    """a great bell: a hum note under the strike, partials beating against each other"""
    f = mtof(m)
    parts = [(0.5, 0.5, 0.5), (1.0, 0.7, 0.35), (1.19, 0.35, 0.3), (1.5, 0.3, 0.25), (2.0, 0.35, 0.2), (2.52, 0.2, 0.14), (3.01, 0.15, 0.1), (4.1, 0.08, 0.07)]
    x = mix(*[osc(f * r, d) * (1 + 0.15 * np.sin(2 * np.pi * (0.7 + i * 0.3) * t_(d))) * env(d, a=0.003, decay=d * k) * a for i, (r, a, k) in enumerate(parts)])
    return mix(x, band(noise(0.05), 800, 5000) * env(0.05, decay=0.01) * 0.3) * vol


def wood(vol=1.0, f=420):
    """a knock on old wood"""
    d = 0.14
    return mix(osc(sweep(f, f * 0.8, d), d) * env(d, decay=0.025) * 0.6, band(noise(d), 300, 2500) * env(d, decay=0.012) * 0.5) * vol


def rattle(d=0.5, n=10, f=700, vol=0.6, spread=0.5):
    """loose iron: a run of small clinks"""
    return mix(*[at(d, iron(0.12, f * float(rng.uniform(1 - spread * 0.5, 1 + spread)), float(rng.uniform(0.3, 1.0)), 1.4), i * (d - 0.12) / n + float(rng.uniform(0, 0.02))) for i in range(n)]) * vol


def chainlinks(d=0.9, vol=0.7):
    return mix(rattle(d, 16, 900, 0.7, 0.7), band(noise(d), 2000, 7000) * env(d, a=0.05, decay=d * 0.4) * 0.15) * vol


def ratchet(d=1.2, rate=14, vol=0.6, f=1100):
    """a winch or a portcullis chain: clicks at a steady rate over a grinding rumble"""
    n = int(d * rate)
    clicks = mix(*[at(d, mix(clack(0.5, f * float(rng.uniform(0.9, 1.1))), iron(0.08, 520, 0.25)), i / rate) for i in range(n)])
    grind = band(noise(d), 120, 900) * env(d, a=0.1, decay=None, release=0.2) * 0.4
    return mix(clicks, grind) * vol


def stone_grind(d=1.2, vol=0.8):
    """a heavy stone dragging: low rough noise with a wandering pitch"""
    t = t_(d)
    rough = band(noise(d), 60, 700) * (0.6 + 0.4 * np.sin(2 * np.pi * 9 * t + 2 * np.sin(2 * np.pi * 1.3 * t)))
    return mix(rough, creak(d, 70, 55, 0.25, 0.9)) * env(d, a=0.08, decay=None, release=0.25) * vol


def fire(d=1.0, vol=0.6, roar=0.6):
    """flames: a low roar and crackles"""
    k = int(SR * d)
    roar_x = lowpass(noise(d), 500) * roar
    crack = highpass(noise(d), 2200) * (rng.uniform(0, 1, k) > 0.993) * 3
    return mix(roar_x, lowpass(crack, 9000)) * vol


def ignite(d=0.8, vol=0.8):
    """a fire catching: a whoosh that blooms into a roar"""
    k = int(SR * d)
    up = np.linspace(0, 1, k) ** 0.4
    return mix(band(noise(d), 200, 3000) * env(d, a=0.04, decay=d * 0.35) * 0.8, fire(d, 0.6) * up * env(d, a=0.1, decay=d * 0.6)) * vol


def glug(n=4, vol=0.6):
    """liquid poured: rising bubbles"""
    d = 0.11 * n + 0.2
    return mix(*[at(d, osc(sweep(float(rng.uniform(260, 380)), float(rng.uniform(700, 1000)), 0.09), 0.09) * env(0.09, a=0.005, decay=0.04) * 0.5, i * 0.11) for i in range(n)]) * vol


def coins(n=6, d=0.6, vol=0.6):
    return mix(*[at(d, iron(0.3, float(rng.uniform(2400, 3600)), float(rng.uniform(0.3, 0.9)), 1.6), float(rng.uniform(0, d * 0.55))) for _ in range(n)]) * vol


def zip_(d=0.18, f0=5000, f1=1600, vol=0.6):
    """a dart through the air"""
    k = int(SR * d)
    x = noise(d)
    out = np.zeros(k)
    seg = 6
    for i in range(seg):
        a, b = i * k // seg, (i + 1) * k // seg
        fc = f0 + (f1 - f0) * i / seg
        out[a:b] = band(x, fc * 0.7, fc * 1.3)[a:b]
    return out * np.sin(np.linspace(0, np.pi, k)) ** 1.5 * vol


def squeal(d=0.6, f0=2200, f1=3200, vol=0.6):
    t = t_(d)
    f = sweep(f0, f1, d) * (1 + 0.06 * np.sin(2 * np.pi * 18 * t))
    return band(mix(osc(f, d, "saw"), osc(f * 1.5, d, "saw") * 0.4), 1500, 7000) * env(d, a=0.02, decay=d * 0.5, release=0.1) * vol


def choir_chord(ms, d=1.6, vol=0.35):
    """voices: saws through two vowel formants"""
    x = mix(*[osc(mtof(m) * (1 + 0.004 * np.sin(2 * np.pi * (4.5 + i) * t_(d))), d, "saw") for i, m in enumerate(ms)])
    v = mix(band(x, 550, 850), band(x, 1000, 1300) * 0.6)
    return v * env(d, a=d * 0.3, decay=None, release=d * 0.4) * vol


def fx():
    S = {}
    # menus and flow
    S["tap"] = mix(wood(0.7, 520), lowpass(noise(0.02), 2500) * env(0.02, decay=0.005) * 0.15)
    S["select"] = hall(mix(toll(62, 1.4, 0.45), at(1.6, chime(74, 0.6, 0.35), 0.05)), 0.5, 0.35)
    S["buy"] = reverb(mix(coins(9, 0.7, 0.7), at(1.2, chime(84, 0.8, 0.4), 0.15), at(1.2, chime(91, 0.7, 0.3), 0.27)), 0.6, 0.35)
    S["count"] = hall(toll(57, 1.6, 0.6), 0.6, 0.4)
    d = 3.4
    S["start"] = hall(mix(riser(1.4, 150, 2200, 0.2), at(d, chainlinks(0.8, 0.4), 0.2), at(d, braam(33, 1.8, 0.6), 1.3), at(d, toll(45, 2.0, 0.7), 1.32), at(d, strings_hit(1.2, 0.25, 79), 1.3)), 0.9, 0.45)
    d = 3.0
    S["next"] = hall(mix(ratchet(1.0, 12, 0.4), at(d, braam(36, 1.4, 0.45), 0.9), at(d, toll(57, 1.8, 0.55), 0.95), at(d, chime(76, 1.2, 0.25), 1.15)), 0.9, 0.45)
    # steps
    S["step_wood"] = mix(thump(0.18, 120, 0.7, 0.2), band(noise(0.2), 300, 1800) * env(0.2, decay=0.03) * 0.45, at(0.2, creak(0.1, 280, 240, 0.08, 0.9), 0.04))
    S["step_stone"] = mix(thump(0.12, 170, 0.5, 0.6), band(noise(0.18), 1800, 8000) * env(0.18, decay=0.012) * 0.55, at(0.18, band(noise(0.05), 3000, 9000) * env(0.05, decay=0.01) * 0.25, 0.03))
    S["step_soft"] = mix(thump(0.16, 80, 0.5, 0.05), lowpass(noise(0.22), 900) * env(0.22, a=0.01, decay=0.04) * 0.6, at(0.22, band(noise(0.06), 2000, 6000) * env(0.06, decay=0.02) * 0.12, 0.05))
    # doors
    S["door_open"] = reverb(mix(clack(0.7, 900), at(1.4, iron(0.3, 260, 0.3), 0.03), at(1.4, creak(1.1, 210, 150, 0.45, 0.85), 0.12)), 0.6, 0.4)
    S["door_close"] = reverb(mix(at(0.8, thump(0.35, 70, 1.0, 0.5), 0.05), at(0.8, iron(0.4, 240, 0.35), 0.08), at(0.8, clack(0.6, 800), 0.1)), 0.7, 0.45)
    S["door_bang"] = hall(mix(thump(0.6, 55, 1.0, 0.9), boom(0.8, 70, 28, 0.8), at(0.9, iron(0.6, 200, 0.4), 0.02), band(noise(0.4), 200, 2500) * env(0.4, decay=0.06) * 0.6), 0.9, 0.5)
    S["door_locked"] = reverb(mix(*[at(0.7, mix(iron(0.15, 480, 0.5, 1.3), thump(0.06, 160, 0.4, 0.5)), i * 0.12 + float(rng.uniform(0, 0.02))) for i in range(4)]), 0.5, 0.3)
    S["unlock"] = reverb(mix(rattle(0.3, 4, 1400, 0.5), at(0.9, mix(clack(0.9, 700), iron(0.3, 300, 0.4)), 0.25), at(1.2, chime(76, 0.8, 0.3), 0.35)), 0.6, 0.35)
    S["sealed"] = hall(mix(thump(0.4, 60, 0.8, 0.3), at(1.2, toll(43, 1.0, 0.4), 0.02)), 0.6, 0.4)
    # pickups
    S["key"] = reverb(mix(rattle(0.35, 5, 1800, 0.6, 0.6), at(1.0, chime(81, 0.8, 0.45), 0.12), at(1.0, chime(88, 0.7, 0.3), 0.22)), 0.6, 0.4)
    S["note"] = reverb(mix(paper(0.4, 0.9), at(1.0, chime(74, 0.8, 0.35), 0.2), at(1.0, chime(81, 0.6, 0.2), 0.3)), 0.6, 0.35)
    S["fuse"] = reverb(mix(iron(0.4, 620, 0.6, 1.2), at(0.6, clack(0.5, 1600), 0.04), at(0.8, chime(84, 0.5, 0.25), 0.08)), 0.5, 0.3)
    S["fuse_in"] = reverb(mix(thump(0.15, 140, 0.6, 0.6), at(1.0, ratchet(0.6, 16, 0.5), 0.05), at(1.0, iron(0.4, 420, 0.35), 0.06)), 0.6, 0.35)
    d = 2.6
    S["power"] = hall(mix(ratchet(0.9, 14, 0.5), at(d, ignite(1.4, 0.8), 0.7), at(d, chord([50, 57, 62], 1.4, "saw", 1500, 0.22), 1.0), at(d, toll(62, 1.4, 0.35), 1.0)), 0.8, 0.4)
    S["candle"] = reverb(mix(ignite(1.0, 0.85), at(1.2, chime(74, 0.7, 0.25), 0.2)), 0.6, 0.35)
    S["mask"] = reverb(mix(iron(0.9, 880, 0.5, 1.4), at(1.0, chime(79, 0.8, 0.3), 0.06)), 0.6, 0.4)
    S["mask_in"] = hall(mix(thump(0.2, 110, 0.6, 0.4), at(1.8, choir_chord([57, 64, 69, 72], 1.6, 0.4), 0.15), at(1.8, chime(81, 1.2, 0.3), 0.3)), 0.8, 0.45)
    S["musicbox"] = hall(mix(*[at(2.4, toll(m, 1.4, 0.35), i * 0.28) for i, m in enumerate([72, 75, 79, 77, 75, 72])]), 0.7, 0.4)
    S["battery"] = mix(clack(0.5, 1200), at(0.7, glug(4, 0.7), 0.05), at(0.8, chime(84, 0.5, 0.25), 0.4))
    S["heart"] = reverb(mix(osc(sweep(900, 400, 0.05), 0.05) * env(0.05, decay=0.01) * 0.6, at(0.8, glug(3, 0.5), 0.08), at(1.1, chime(76, 0.8, 0.4), 0.3), at(1.1, chime(83, 0.8, 0.35), 0.4)), 0.6, 0.4)
    S["shard"] = mix(iron(0.4, 3000, 0.45, 1.5), at(0.5, chime(91, 0.4, 0.35, 1.3), 0.02))
    # searching and hiding
    S["search"] = mix(*[at(0.6, mix(wood(float(rng.uniform(0.3, 0.6)), float(rng.uniform(300, 520))), band(noise(0.08), 400, 2500) * env(0.08, a=0.01, decay=0.03) * 0.4), i * 0.1) for i in range(5)], at(0.6, creak(0.25, 300, 260, 0.2, 0.8), 0.2))
    S["found"] = reverb(mix(wood(0.4, 450), at(0.9, chime(83, 0.7, 0.45), 0.05)), 0.5, 0.35)
    S["empty"] = mix(wood(0.5, 300), at(0.4, wood(0.35, 260), 0.12))
    S["hide"] = reverb(mix(creak(0.4, 240, 200, 0.35, 0.8), at(0.8, thump(0.2, 100, 0.6, 0.4), 0.32), at(0.8, clack(0.5, 900), 0.34)), 0.3, 0.3)
    S["unhide"] = reverb(mix(clack(0.5, 900), at(0.7, creak(0.45, 220, 260, 0.35, 0.8), 0.04)), 0.4, 0.3)
    # the hunters
    S["seen"] = hall(mix(growl(0.5, 70, 0.7), at(1.1, shriek(0.9, 600, 950, 0.8), 0.15)), 0.9, 0.45)
    S["heard"] = hall(mix(breath(0.6, True, 0.5, 300, 1500), at(1.0, growl(0.5, 58, 0.6), 0.4)), 0.8, 0.4)
    S["lost"] = hall(mix(growl(1.0, 46, 0.6), at(1.4, breath(0.8, False, 0.4, 250, 1200), 0.6)), 0.9, 0.45)
    S["glimpse"] = hall(mix(breath(0.5, True, 0.6, 400, 2200), at(0.9, rattle(0.4, 4, 1500, 0.25), 0.3)), 0.8, 0.4)
    S["growl"] = hall(growl(1.3, 50, 1.0), 0.9, 0.4)
    S["shriek"] = hall(mix(shriek(1.2, 800, 1300, 0.9), growl(0.8, 60, 0.4)), 1.0, 0.5)
    S["whisper"] = hall(mix(*[at(1.6, breath(float(rng.uniform(0.15, 0.32)), True, float(rng.uniform(0.25, 0.5)), 1000, 3400), i * 0.24 + float(rng.uniform(0, 0.08))) for i in range(5)]), 1.0, 0.6)
    S["armor_clank"] = hall(mix(iron(0.5, 260, 0.7), at(0.7, iron(0.4, 340, 0.5), 0.12), at(0.7, thump(0.15, 90, 0.5, 0.3), 0.0)), 0.7, 0.4)
    S["armor_creak"] = hall(mix(creak(0.8, 420, 360, 0.5, 0.95), at(0.9, iron(0.4, 600, 0.25, 1.4), 0.3)), 0.8, 0.45)
    S["gnaw_skitter"] = reverb(mix(*[at(0.8, clack(float(rng.uniform(0.3, 0.8)), float(rng.uniform(1400, 2600))), i * 0.042 + float(rng.uniform(0, 0.02))) for i in range(15)]), 0.6, 0.35)
    S["gnaw_shriek"] = hall(mix(squeal(0.7, 2400, 3400, 0.7), at(0.8, squeal(0.3, 3000, 2200, 0.4), 0.35)), 0.8, 0.45)
    d = 2.2
    S["caught"] = hall(mix(strings_hit(1.6, 1.0, 88), shriek(1.0, 1100, 800, 0.5), at(d, boom(1.2, 60, 22, 0.8), 0.05)), 1.0, 0.45)
    S["sting"] = hall(mix(strings_hit(1.3, 0.9, 85), at(1.3, osc(sweep(80, 40, 1.0), 1.0, "saw") * env(1.0, decay=0.4) * 0.3, 0.0)), 1.0, 0.45)
    # the keep
    k = int(SR * 1.4)
    S["lights_out"] = hall(mix(band(noise(1.4), 300, 4000) * np.linspace(1, 0, k) ** 2 * 0.7, at(1.6, osc(sweep(260, 40, 1.2), 1.2, "saw") * env(1.2, decay=0.4) * 0.2, 0.1), at(1.6, thump(0.4, 50, 0.8, 0.2), 0.05)), 1.0, 0.5)
    S["lights_on"] = reverb(mix(*[at(1.2, ignite(0.5, 0.5), i * 0.18) for i in range(3)]), 0.6, 0.35)
    rum = lowpass(noise(3.2), 160) * env(3.2, a=0.05, decay=1.1) * 1.6
    S["thunder"] = mix(band(noise(0.18), 1200, 6000) * env(0.18, decay=0.05) * 0.5, at(3.4, rum, 0.08), at(3.4, lowpass(noise(1.0), 400) * env(1.0, decay=0.3) * 0.8, 0.12))
    S["chains"] = hall(chainlinks(1.1, 0.7), 0.8, 0.5)
    S["drip"] = hall(osc(sweep(1400, 600, 0.07), 0.07) * env(0.07, a=0.002, decay=0.025) * 0.6, 0.9, 0.6)
    S["creak"] = hall(mix(creak(0.9, 160, 120, 0.5, 0.9), at(1.2, thump(0.12, 100, 0.4, 0.3), 0.8)), 0.9, 0.45)
    d = 4.2
    S["dawn"] = hall(mix(*[at(d, toll(50, 2.4, 0.6), i * 0.9) for i in range(3)], at(d, chord([50, 57, 62, 66], 2.0, "saw", 1800, 0.18) * env(2.0, a=0.6, decay=None, release=0.8), 1.8)), 1.0, 0.4)
    d = 3.2
    S["escape"] = hall(mix(ratchet(1.6, 13, 0.55), at(d, whoosh(1.4, 200, 2500, 0.35), 1.0), at(d, chord([57, 64, 69, 72], 1.8, "saw", 2200, 0.25), 1.2), at(d, toll(69, 1.6, 0.4), 1.3)), 1.0, 0.45)
    d = 2.8
    S["win"] = hall(mix(*[at(d, toll(m, 1.4, 0.4), i * 0.18) for i, m in enumerate([69, 72, 76, 81])], at(d, choir_chord([57, 64, 69], 1.6, 0.3), 0.6)), 1.0, 0.4)
    d = 3.0
    S["fail"] = hall(mix(strings_hit(1.2, 0.55, 74), at(d, braam(29, 2.0, 0.65), 0.4), at(d, toll(41, 2.2, 0.55), 0.45)), 1.0, 0.45)
    S["code_ok"] = hall(mix(stone_grind(0.9, 0.6), at(1.6, chime(76, 0.9, 0.4), 0.6), at(1.6, chime(83, 0.9, 0.35), 0.72), at(1.6, shimmer(0.8, 3000, 7000, 8, 0.2), 0.6)), 0.7, 0.4)
    S["code_bad"] = hall(mix(thump(0.4, 55, 0.9, 0.4), at(0.9, toll(40, 0.8, 0.45), 0.02), at(0.9, creak(0.4, 90, 70, 0.3), 0.1)), 0.7, 0.4)
    S["keypad"] = mix(wood(0.4, 380), iron(0.12, 700, 0.2))
    d = 1.6
    S["sense"] = hall(mix(shimmer(1.2, 1500, 6000, 22, 0.45), osc(sweep(200, 800, 1.0), 1.0, "tri") * env(1.0, a=0.3, decay=None, release=0.5) * 0.15, at(d, chime(79, 1.0, 0.35, 2.0), 0.1)), 1.0, 0.5)
    S["tired"] = mix(breath(0.45, True, 0.7, 400, 2600), at(1.2, breath(0.55, False, 0.6, 300, 2000), 0.5))
    S["battery_low"] = mix(*[at(0.9, mix(band(noise(0.08), 1500, 6000) * env(0.08, decay=0.02) * 0.6, lowpass(noise(0.15), 400) * env(0.15, decay=0.05) * 0.5), i * 0.25 + float(rng.uniform(0, 0.05))) for i in range(3)])
    S["light_on"] = mix(iron(0.2, 900, 0.4, 1.3), at(0.5, band(noise(0.3), 300, 2500) * env(0.3, a=0.03, decay=0.1) * 0.35, 0.02))
    S["light_off"] = mix(iron(0.2, 700, 0.45, 1.2), at(0.3, clack(0.4, 900), 0.02))
    d = 2.6
    S["seal_open"] = hall(mix(stone_grind(1.6, 0.8), at(d, toll(57, 1.6, 0.45), 0.6), at(d, toll(64, 1.4, 0.35), 0.85), at(d, shimmer(1.2, 3000, 8000, 10, 0.2), 0.7)), 1.0, 0.45)
    d = 3.4
    S["boss"] = hall(mix(toll(38, 2.4, 0.8), at(d, braam(28, 2.0, 0.7), 1.0), at(d, choir_chord([50, 53, 57], 2.0, 0.35), 1.0), at(d, growl(1.4, 42, 0.5), 1.3)), 1.0, 0.5)
    S["wake"] = hall(mix(breath(0.9, True, 0.6, 250, 1400), at(2.0, growl(1.0, 48, 0.7), 0.6), at(2.0, chainlinks(0.5, 0.25), 1.1)), 1.0, 0.45)
    # the traps
    S["spike_warn"] = reverb(rattle(0.5, 12, 520, 0.7, 0.4), 0.5, 0.3)
    S["spike_up"] = reverb(mix(band(noise(0.12), 2500, 9000) * env(0.12, a=0.002, decay=0.03) * 0.8, iron(0.5, 1300, 0.55, 1.5), thump(0.15, 120, 0.5, 0.6)), 0.6, 0.35)
    k = int(SR * 0.55)
    wsh = band(noise(0.55), 250, 2200) * np.sin(np.linspace(0, np.pi, k)) ** 3
    S["blade_whoosh"] = reverb(mix(wsh * 0.9, osc(sweep(180, 120, 0.55), 0.55, "saw") * np.sin(np.linspace(0, np.pi, k)) ** 3 * 0.06), 0.5, 0.3)
    S["plate_click"] = reverb(mix(clack(0.9, 650), at(0.5, mix(thump(0.15, 140, 0.5, 0.5), iron(0.25, 380, 0.35)), 0.06)), 0.6, 0.35)
    S["dart"] = reverb(mix(*[at(0.5, zip_(0.18, float(rng.uniform(4500, 6000)), 1600, 0.6), i * 0.06) for i in range(3)], at(0.5, clack(0.4, 1100), 0.0)), 0.5, 0.3)
    S["gate_rattle"] = reverb(mix(chainlinks(0.8, 0.6), at(0.9, iron(0.3, 220, 0.3), 0.1)), 0.6, 0.35)
    S["gate_slam"] = hall(mix(boom(0.9, 80, 26, 1.0), iron(1.2, 180, 0.7), at(1.3, iron(0.8, 240, 0.35), 0.05), band(noise(0.25), 400, 4000) * env(0.25, decay=0.05) * 0.6), 0.9, 0.5)
    S["gate_rise"] = reverb(ratchet(1.0, 15, 0.6, 1000), 0.6, 0.35)
    S["hurt"] = reverb(mix(thump(0.3, 90, 1.0, 0.8), band(noise(0.15), 300, 3000) * env(0.15, decay=0.04) * 0.6, at(0.7, osc(sweep(260, 170, 0.3), 0.3, "saw") * env(0.3, a=0.01, decay=0.12) * 0.15, 0.02), at(0.7, strings_hit(0.6, 0.3, 80), 0.0)), 0.5, 0.3)
    S["flare"] = hall(mix(band(noise(0.25), 1500, 8000) * env(0.25, a=0.002, decay=0.06) * 0.6, ignite(1.3, 1.0), osc(sweep(90, 45, 0.9), 0.9) * env(0.9, decay=0.3) * 0.4), 0.8, 0.4)
    S["flare_scare"] = hall(mix(shriek(0.6, 1100, 700, 0.7), growl(0.5, 70, 0.4)), 0.8, 0.45)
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
        mp3 = os.path.join(out, f"sfx_keep_{name}.mp3")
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
