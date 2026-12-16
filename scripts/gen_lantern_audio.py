"""Lanternlost sound effects: original synth sounds made from oscillators, filtered noise, bell partials and buzzing
mains hum — the menu taps and the VHS-flavoured stage stings, footsteps on carpet, tile, water and metal grates,
pickups (glimmers, keycards, fuses, batteries, hearts, flares, tokens), keycard doors sliding and refusing, the fuse
box and the lights coming back, breakers clunking, radio beacons and the radio's ping, hiding and leaving, the lift
(doors opening, the ding, closing), escape, win and fail, the hunters (the Hummer's tube buzz, the Grinner's giggle,
the Skitter's clicks, the Mimic's bite, the Drifter's moan, your Echo's step, the Watcher's alarm, the Howlers' howl
and pant, the Warden's charge and slam), being seen and caught, the halls shifting, trains, steam, sparks, splashes,
slips, running out of breath, the lantern fading and dying, the Field Journal and the safe lamps.
The music and the room sounds are played live in the browser (src/lantern/music.ts, src/lantern/engine.ts), so there
are no music files.

usage: python scripts/gen_lantern_audio.py [out=public/audio/arcade]   (needs numpy and ffmpeg)
  Files: sfx_lantern_<name>.mp3
"""
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_honk_audio import SR, at, echo, env, highpass, lowpass, mix, noise, osc, sweep, t_  # noqa: E402
from gen_codefall_audio import blip, boom, braam, chord, crush, mtof, riser, whoosh, zap  # noqa: E402
from gen_gloam_audio import band, breath, buzz, chime, clack, creak, growl, jingle, musicbox, reverb, shimmer, shriek, strings_hit, thump  # noqa: E402

rng = np.random.default_rng(20261217)


def hum(d, f=120, vol=0.5, wob=0.0):
    """mains hum through an old ballast: a buzzing fundamental with odd harmonics"""
    t = t_(d)
    f2 = f * (1 + wob * np.sin(2 * np.pi * 3.1 * t))
    x = mix(osc(f2, d) * 0.6, osc(f2 * 3, d) * 0.25, osc(f2 * 5, d) * 0.12, np.sign(np.sin(2 * np.pi * np.cumsum(f2) / SR)) * 0.12)
    return band(x, 90, 3200) * vol


def tape(x, wow=0.004, rate=0.7):
    """an old tape: the pitch wavers a little (wow) and the top end is soft"""
    n = len(x)
    t = np.arange(n) / SR
    idx = np.clip(np.arange(n) + (np.sin(2 * np.pi * rate * t) * wow * SR), 0, n - 1)
    return lowpass(np.interp(idx, np.arange(n), x), 7000)


def step(kind, vol=1.0):
    d = 0.2
    if kind == "soft":
        return mix(thump(0.14, 85, 0.5, 0.04), lowpass(noise(d), 800) * env(d, a=0.01, decay=0.035) * 0.55) * vol
    if kind == "hard":
        return mix(thump(0.1, 170, 0.45, 0.5), band(noise(d), 1600, 7500) * env(d, decay=0.014) * 0.6) * vol
    if kind == "water":
        drops = mix(*[at(0.3, osc(sweep(float(rng.uniform(500, 900)), float(rng.uniform(1200, 2000)), 0.05), 0.05) * env(0.05, decay=0.015) * 0.3, float(rng.uniform(0, 0.08))) for _ in range(4)])
        return mix(band(noise(0.3), 400, 4000) * env(0.3, a=0.01, decay=0.06) * 0.6, drops, thump(0.1, 90, 0.3, 0.0)) * vol
    # metal grate
    return mix(thump(0.12, 140, 0.45, 0.3), osc(820, 0.25) * env(0.25, decay=0.06) * 0.18, osc(1310, 0.25) * env(0.25, decay=0.04) * 0.12, band(noise(d), 2000, 8000) * env(d, decay=0.012) * 0.4) * vol


def slide_door(d=0.6, vol=0.8, opening=True):
    """a sliding steel door on a runner: a rumble and a pneumatic hiss"""
    run = band(noise(d), 120, 900) * env(d, a=0.05, decay=None, release=0.12) * 0.6
    hiss = band(noise(d * 0.6), 2500, 8000) * env(d * 0.6, a=0.01, decay=d * 0.25) * 0.35
    whine = osc(sweep(220, 300, d) if opening else sweep(300, 220, d), d, "tri") * env(d, a=0.05, release=0.1) * 0.1
    return mix(run, hiss, whine, at(d + 0.2, thump(0.15, 120, 0.6, 0.6), d)) * vol


def ding(m=81, vol=0.7):
    return reverb(mix(chime(m, 1.3, 0.7, 0.6), at(1.6, chime(m - 4, 1.4, 0.6, 0.6), 0.32)), 0.7, 0.4)


def giggle(n=5, top=84, vol=0.6):
    return echo(mix(*[at(0.9, osc(sweep(mtof(top + (i % 2) * 3), mtof(top - 2 + (i % 2) * 3), 0.09), 0.09, "tri") * env(0.09, a=0.01, decay=0.04) * 0.5, i * 0.1) for i in range(n)]), 0.13, 0.35, 3) * vol


def click_burst(n=14, lo=900, hi=1900, gap=0.045, vol=0.7):
    d = n * gap + 0.2
    return mix(*[at(d, clack(float(rng.uniform(0.3, 0.8)), float(rng.uniform(lo, hi))), i * gap + float(rng.uniform(0, 0.02))) for i in range(n)]) * vol


def howl(d=1.6, f0=440, f1=620, vol=0.8):
    t = t_(d)
    f = np.interp(t, [0, d * 0.3, d * 0.75, d], [f0, f1, f1 * 0.98, f0 * 0.8]) * (1 + 0.012 * np.sin(2 * np.pi * 5.5 * t))
    x = mix(osc(f, d) * 0.7, osc(f * 2, d) * 0.2, osc(f * 3.01, d) * 0.08, band(noise(d), 800, 3000) * 0.08)
    return x * env(d, a=0.25, decay=None, release=0.5) * vol


def fx():
    S = {}
    # menus and flow
    S["tap"] = mix(clack(0.5, 1700), lowpass(noise(0.03), 2000) * env(0.03, decay=0.008) * 0.2)
    S["select"] = reverb(mix(blip(76, 0.09, "tri", 0.4), at(0.6, chime(81, 0.5, 0.45), 0.06)), 0.5, 0.35)
    S["buy"] = reverb(mix(jingle(4, 0.4, 0.45), chime(84, 0.8, 0.5), at(1.0, chime(91, 0.8, 0.4), 0.12)), 0.6, 0.4)
    d = 3.0
    S["start"] = reverb(tape(mix(hum(2.6, 120, 0.25) * env(2.6, a=0.6, decay=None, release=0.6), riser(1.3, 200, 2600, 0.22), at(d, braam(33, 1.6, 0.55), 1.25), at(d, chime(57, 1.6, 0.5), 1.3), at(d, chime(64, 1.4, 0.35), 1.45))), 0.9, 0.5)
    d = 2.8
    S["next"] = reverb(mix(ding(81, 0.5), at(d, braam(36, 1.4, 0.45), 0.8), at(d, chime(69, 1.4, 0.4), 0.85), at(d, chime(76, 1.2, 0.3), 0.95), at(d, hum(1.2, 120, 0.15) * env(1.2, a=0.3, release=0.4), 1.0)), 0.9, 0.45)
    # steps
    S["step_soft"] = step("soft")
    S["step_hard"] = step("hard")
    S["step_water"] = step("water")
    S["step_metal"] = step("metal")
    # pickups
    S["glimmer"] = mix(chime(88, 0.6, 0.55, 1.6), at(0.6, chime(95, 0.5, 0.35, 1.6), 0.05), shimmer(0.5, 4000, 9000, 6, 0.2))
    S["keycard"] = reverb(mix(clack(0.6, 2100), at(0.9, blip(84, 0.07, "square", 0.25), 0.05), at(0.9, blip(91, 0.1, "square", 0.25), 0.13), at(0.9, chime(84, 0.6, 0.35), 0.2)), 0.5, 0.35)
    S["door_open"] = reverb(mix(blip(79, 0.06, "square", 0.2), at(0.9, slide_door(0.6, 0.8, True), 0.05)), 0.5, 0.3)
    S["door_locked"] = reverb(mix(buzz(0.35, 70, 0.5) * env(0.35, a=0.005, decay=0.2), at(0.6, blip(52, 0.12, "square", 0.3), 0.0), at(0.6, blip(48, 0.18, "square", 0.3), 0.14)), 0.5, 0.35)
    S["fuse"] = mix(clack(0.6, 1900), at(0.5, buzz(0.25, 120, 0.25) * env(0.25, decay=0.08), 0.03), at(0.6, chime(84, 0.4, 0.3), 0.06))
    S["fuse_in"] = reverb(mix(thump(0.12, 160, 0.6, 0.8), at(0.8, buzz(0.5, 60, 0.4) * env(0.5, a=0.01, decay=0.2), 0.05), at(0.8, band(noise(0.08), 3000, 9000) * env(0.08, decay=0.02) * 0.6, 0.04)), 0.5, 0.3)
    d = 2.4
    S["power_on"] = reverb(mix(thump(0.2, 70, 0.9, 0.8), *[at(d, mix(clack(0.5, 1300), hum(0.5, 120, 0.25) * env(0.5, a=0.01, decay=0.25)), 0.2 + i * 0.28 + float(rng.uniform(0, 0.06))) for i in range(4)], at(d, hum(1.4, 120, 0.3) * env(1.4, a=0.3, release=0.5), 0.9)), 0.8, 0.4)
    S["breaker"] = reverb(mix(thump(0.35, 60, 1.0, 0.9), boom(0.6, 90, 35, 0.6), at(0.9, clack(0.8, 900), 0.0), at(0.9, buzz(0.5, 60, 0.35) * env(0.5, a=0.01, decay=0.2), 0.05), at(1.0, chime(76, 0.7, 0.35), 0.15)), 0.8, 0.45)
    S["breaker_tick"] = mix(clack(0.5, 1500), osc(1000, 0.04) * env(0.04, decay=0.01) * 0.2)
    S["beacon"] = reverb(mix(*[at(1.4, blip(m, 0.12, "tri", 0.35), i * 0.12) for i, m in enumerate([76, 83, 88])], at(1.4, chime(88, 1.0, 0.4), 0.36), at(1.4, crush(band(noise(0.4), 600, 4000) * env(0.4, decay=0.15) * 0.3, 5, 4), 0.0)), 0.7, 0.4)
    S["radio_ping"] = mix(osc(1320, 0.07, "tri") * env(0.07, a=0.002, decay=0.025) * 0.5, crush(band(noise(0.06), 800, 5000) * env(0.06, decay=0.02) * 0.25, 5, 5))
    S["battery"] = mix(clack(0.5, 1400), at(0.5, osc(sweep(400, 1600, 0.25), 0.25, "tri") * env(0.25, a=0.02, decay=0.12) * 0.3, 0.05), at(0.6, chime(88, 0.4, 0.3), 0.2))
    S["heart"] = reverb(mix(thump(0.18, 70, 0.8, 0.0), at(0.6, thump(0.18, 66, 0.6, 0.0), 0.2), at(1.0, chime(76, 0.8, 0.4), 0.05), at(1.0, chime(83, 0.8, 0.35), 0.15)), 0.6, 0.4)
    S["flare_pick"] = mix(clack(0.5, 1200), at(0.5, band(noise(0.2), 1500, 6000) * env(0.2, decay=0.06) * 0.3, 0.03), at(0.6, chime(79, 0.4, 0.3), 0.1))
    d = 1.6
    S["flare"] = reverb(mix(band(noise(0.15), 2000, 8000) * env(0.15, decay=0.04) * 0.7, at(d, band(noise(1.3), 600, 6000) * env(1.3, a=0.02, decay=0.6) * 0.55, 0.05), at(d, boom(0.5, 120, 50, 0.5), 0.02), at(d, shimmer(1.0, 2000, 6000, 12, 0.25), 0.1)), 0.7, 0.4)
    S["token"] = mix(chime(93, 0.35, 0.5, 1.5), at(0.4, chime(98, 0.3, 0.3, 1.5), 0.05))
    S["hide"] = reverb(mix(creak(0.3, 300, 240, 0.35), at(0.7, thump(0.2, 100, 0.7, 0.5), 0.25), at(0.7, clack(0.4, 1100), 0.27)), 0.3, 0.3)
    S["unhide"] = reverb(mix(clack(0.4, 1200), at(0.6, creak(0.35, 240, 300, 0.35), 0.03)), 0.4, 0.3)
    # the lift
    S["lift_open"] = reverb(mix(at(1.1, slide_door(0.8, 0.8, True), 0.0), at(1.1, hum(0.8, 120, 0.12) * env(0.8, a=0.2, release=0.3), 0.2)), 0.6, 0.35)
    S["lift_ding"] = ding(84, 0.7)
    S["lift_close"] = reverb(slide_door(0.6, 0.8, False), 0.5, 0.3)
    d = 3.0
    S["escape"] = reverb(mix(riser(1.2, 200, 2400, 0.25), at(d, chord([57, 64, 69, 72], 1.6, "saw", 2400, 0.28), 0.9), at(d, chime(81, 1.4, 0.45), 1.0), at(d, chime(88, 1.2, 0.3), 1.2)), 1.0, 0.5)
    d = 2.6
    S["win"] = reverb(mix(*[at(d, chime(m, 1.2, 0.5), i * 0.15) for i, m in enumerate([69, 72, 76, 81, 84])], at(d, chord([57, 64, 69], 1.6, "saw", 2400, 0.28), 0.6)), 1.0, 0.45)
    d = 3.0
    S["fail"] = reverb(tape(mix(strings_hit(1.2, 0.55, 76), at(d, braam(29, 2.0, 0.7), 0.4), at(d, chime(45, 2.0, 0.5, 0.5), 0.45), at(d, hum(1.8, 120, 0.25) * np.linspace(1, 0, int(SR * 1.8)), 0.6)), 0.012, 0.4), 1.0, 0.5)
    S["hurt"] = mix(thump(0.25, 80, 1.0, 0.8), band(noise(0.15), 400, 3000) * env(0.15, decay=0.04) * 0.5, at(0.4, osc(sweep(600, 250, 0.25), 0.25, "saw") * env(0.25, decay=0.08) * 0.15, 0.02))
    d = 2.2
    S["caught"] = reverb(mix(strings_hit(1.6, 1.0, 90), shriek(1.0, 1300, 900, 0.55), at(d, boom(1.2, 60, 22, 0.8), 0.05), at(d, crush(band(noise(0.6), 200, 6000) * env(0.6, decay=0.25) * 0.35, 4, 6), 0.0)), 1.0, 0.5)
    S["sting"] = reverb(mix(strings_hit(1.3, 0.85, 86), at(1.3, osc(sweep(80, 40, 1.0), 1.0, "saw") * env(1.0, decay=0.4) * 0.3, 0.0)), 1.0, 0.5)
    S["seen"] = reverb(mix(hum(0.6, 120, 0.4, 0.04) * env(0.6, a=0.01, decay=0.3), shriek(0.7, 700, 1000, 0.6)), 0.9, 0.5)
    S["heard"] = reverb(mix(breath(0.5, True, 0.45, 300, 1500), at(0.9, growl(0.45, 60, 0.5), 0.35)), 0.8, 0.45)
    S["lost"] = reverb(mix(growl(0.9, 48, 0.5), at(1.3, breath(0.7, False, 0.35, 250, 1200), 0.5)), 0.9, 0.5)
    S["glimpse"] = reverb(mix(breath(0.45, True, 0.5, 400, 2200), at(0.9, osc(sweep(300, 240, 0.4), 0.4, "saw") * env(0.4, a=0.05, decay=0.2) * 0.12, 0.3)), 0.8, 0.45)
    # the residents
    S["hummer_buzz"] = reverb(mix(hum(1.2, 120, 0.7, 0.05) * env(1.2, a=0.15, decay=None, release=0.35), at(1.2, crush(band(noise(0.25), 1500, 6000) * env(0.25, decay=0.08) * 0.3, 5, 4), 0.4)), 0.7, 0.4)
    S["grinner_giggle"] = reverb(giggle(6, 86, 0.7), 0.9, 0.55)
    S["skitter_click"] = reverb(click_burst(14, 900, 1900, 0.045, 0.75), 0.6, 0.35)
    S["mimic_bite"] = reverb(mix(clack(1.0, 700), thump(0.2, 110, 0.8, 0.9), at(0.7, growl(0.5, 70, 0.7), 0.05), at(0.7, clack(0.7, 900), 0.12)), 0.6, 0.4)
    S["drifter_moan"] = reverb(mix(osc(sweep(220, 180, 1.6), 1.6, "tri") * env(1.6, a=0.4, release=0.5) * 0.35, osc(sweep(331, 268, 1.6), 1.6) * env(1.6, a=0.5, release=0.5) * 0.15, breath(1.6, False, 0.25, 300, 1600)), 1.0, 0.6)
    S["echo_step"] = reverb(echo(step("hard", 0.7), 0.18, 0.45, 4), 1.0, 0.55)
    S["watcher_alarm"] = reverb(mix(*[at(1.3, mix(osc(sweep(900, 1400, 0.25), 0.25, "square") * env(0.25, a=0.01, decay=None, release=0.03) * 0.25, osc(sweep(450, 700, 0.25), 0.25) * env(0.25, release=0.03) * 0.25), i * 0.3) for i in range(4)]), 0.6, 0.4)
    S["howler_howl"] = reverb(mix(howl(1.6, 430, 600, 0.7), at(1.9, howl(1.4, 470, 650, 0.45), 0.3)), 1.0, 0.6)
    S["howler_pant"] = mix(*[at(1.2, breath(0.12, i % 2 == 0, 0.6, 500, 3000), i * 0.15) for i in range(8)])
    d = 1.4
    S["warden_charge"] = reverb(mix(growl(1.0, 42, 0.9), at(d, whoosh(0.9, 200, 2000, 0.4), 0.4), at(d, boom(0.6, 70, 30, 0.6), 0.1)), 0.9, 0.5)
    S["warden_slam"] = reverb(mix(boom(0.9, 70, 25, 1.0), thump(0.5, 55, 1.0, 1.0), band(noise(0.5), 200, 4000) * env(0.5, decay=0.1) * 0.7, at(1.0, click_burst(6, 400, 1200, 0.05, 0.4), 0.1)), 1.0, 0.55)
    d = 3.2
    S["boss"] = reverb(mix(hum(1.0, 120, 0.3, 0.06) * env(1.0, a=0.1, release=0.3), at(d, braam(28, 2.0, 0.8), 0.9), at(d, strings_hit(1.6, 0.45, 83), 0.9), at(d, growl(1.4, 45, 0.5), 1.1)), 1.0, 0.55)
    # the halls
    S["shift_warn"] = reverb(mix(lowpass(noise(1.4), 120) * env(1.4, a=0.4, release=0.4) * 1.2, osc(sweep(45, 55, 1.4), 1.4) * env(1.4, a=0.5, release=0.3) * 0.5), 0.9, 0.4)
    S["shift"] = reverb(mix(boom(0.8, 60, 28, 0.8), band(noise(1.0), 100, 1200) * env(1.0, a=0.02, decay=0.4) * 0.7, at(1.2, click_burst(8, 300, 900, 0.06, 0.5), 0.1)), 1.0, 0.5)
    t = t_(1.6)
    S["train_horn"] = reverb(mix(osc(mtof(55), 1.2, "saw") * 0.3, osc(mtof(59), 1.2, "saw") * 0.25, osc(mtof(62), 1.2, "saw") * 0.2) * env(1.2, a=0.05, decay=None, release=0.2), 1.0, 0.5)
    S["train_pass"] = reverb(mix(band(noise(1.6), 80, 2500) * np.sin(np.pi * t / 1.6) ** 2 * 1.0, *[at(1.6, thump(0.08, 120, 0.5, 0.6), 0.2 + i * 0.16) for i in range(8)]), 0.6, 0.35)
    S["steam_hiss"] = mix(band(noise(1.0), 1500, 9000) * env(1.0, a=0.02, decay=0.5) * 0.8, thump(0.12, 90, 0.4, 0.3))
    S["spark_zap"] = mix(zap(3000, 400, 0.25, 0.6), crush(band(noise(0.3), 1500, 9000) * env(0.3, decay=0.06) * 0.6, 4, 3), at(0.4, clack(0.5, 2500), 0.05))
    S["splash"] = mix(band(noise(0.4), 300, 4000) * env(0.4, a=0.01, decay=0.12) * 0.7, *[at(0.4, osc(sweep(float(rng.uniform(600, 1000)), float(rng.uniform(1400, 2400)), 0.05), 0.05) * env(0.05, decay=0.015) * 0.3, float(rng.uniform(0.02, 0.2))) for _ in range(6)])
    S["slip"] = mix(band(noise(0.35), 600, 4000) * env(0.35, a=0.02, decay=0.15) * 0.6, osc(sweep(500, 260, 0.3), 0.3, "tri") * env(0.3, decay=0.1) * 0.2)
    S["tired"] = mix(breath(0.4, True, 0.7, 400, 2600), at(1.1, breath(0.5, False, 0.6, 300, 2000), 0.45))
    S["battery_low"] = mix(*[at(0.6, blip(83, 0.08, "tri", 0.4), i * 0.18) for i in range(3)])
    S["battery_dead"] = reverb(mix(osc(sweep(900, 120, 0.7), 0.7, "tri") * env(0.7, decay=0.3) * 0.35, at(1.0, clack(0.5, 900), 0.6), at(1.0, hum(0.4, 120, 0.2) * env(0.4, decay=0.15), 0.0)), 0.7, 0.4)
    S["journal"] = reverb(mix(band(noise(0.25), 1500, 7000) * env(0.25, a=0.02, decay=0.1) * 0.3, at(1.2, chime(76, 0.9, 0.4), 0.1), at(1.2, chime(71, 0.9, 0.3), 0.25)), 0.7, 0.45)
    S["reveal"] = reverb(mix(osc(sweep(200, 90, 0.8), 0.8, "saw") * env(0.8, a=0.05, decay=0.35) * 0.25, band(noise(0.6), 300, 2000) * env(0.6, a=0.1, decay=0.3) * 0.3), 0.9, 0.5)
    S["wake"] = reverb(mix(hum(1.6, 120, 0.3, 0.03) * np.linspace(0, 1, int(SR * 1.6)), at(2.0, growl(0.9, 50, 0.55), 0.8)), 1.0, 0.5)
    S["melt"] = reverb(mix(osc(sweep(600, 120, 0.9), 0.9, "tri") * env(0.9, decay=0.4) * 0.3, shimmer(0.7, 1500, 4000, 8, 0.2)), 0.9, 0.5)
    S["safe"] = reverb(mix(hum(0.5, 120, 0.15) * env(0.5, a=0.05, decay=0.25), at(0.9, chime(79, 0.7, 0.4), 0.05), at(0.9, chime(86, 0.6, 0.3), 0.15)), 0.6, 0.4)
    d = 2.0
    S["hold_done"] = reverb(mix(ding(84, 0.6), at(d, chord([60, 67, 72], 1.2, "saw", 2200, 0.25), 0.4)), 0.8, 0.45)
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
        mp3 = os.path.join(out, f"sfx_lantern_{name}.mp3")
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
