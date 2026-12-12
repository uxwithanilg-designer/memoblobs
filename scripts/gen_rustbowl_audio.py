"""Rustbowl Derby sound effects: original synth sounds made from oscillators, filtered noise and drive — car crashes
in three weights (light bumps, heavy crunches, the T-bone slam), bodywork scraping walls, tyre stacks thumping, metal
clangs, glass shattering and parts falling off, wrecks and takedowns, small and big explosions, cars falling into
water or lava, the four pickups (repair, nitro, armor, power ram), nitro boosts, ramp jumps and landings, air slams,
tyre skids, car horns, drop-in thuds, the hazards (fire jets, the crusher press, spike strips, the wrecking ball,
falling rocks and their warning), the hot bomb (ticking, the alarm when you get it, the pass), the crown zone, the
ring of fire, laps and the finish, win and fail stings, the stage-start and next-stage stings (riser + braam + crash),
the Juggernauts (a diesel roar, the aim alarm, the charge, stunned, hit, going down), the crowd (cheers, an "ooh",
the murmur of the stands), wind and thunder. The music is played live in the browser (src/rustbowl/music.ts), so
there are no music files.

usage: python scripts/gen_rustbowl_audio.py [out=public/audio/arcade]   (needs numpy and ffmpeg)
  Files: sfx_rustbowl_<name>.mp3
"""
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_honk_audio import SR, at, crunch, echo, env, highpass, horn, lowpass, mix, noise, osc, sweep, t_  # noqa: E402
from gen_codefall_audio import blip, boom, braam, chord, drive, mtof, riser, saw2, square, whoosh  # noqa: E402

rng = np.random.default_rng(20261214)


def clang(f, d=0.5, vol=1.0):
    """a metal hit: inharmonic partials that ring and fade"""
    parts = [osc(f * r, d) * env(d, decay=d * (0.3 / (1 + i * 0.6))) * (0.6 / (1 + i)) for i, r in enumerate([1, 2.76, 5.4, 8.93])]
    return mix(*parts, highpass(noise(0.05), 3000) * env(0.05, decay=0.01) * 0.5) * vol


def crumple(d, vol=1.0, low=1.0):
    """bodywork folding: a dense crackle of noise grains over a low thud, with a few panel clangs"""
    k = int(SR * d)
    grains = noise(d) * (rng.uniform(0, 1, k) > 0.72) * np.exp(-t_(d) / (d * 0.35))
    body = mix(lowpass(grains, 3200) * 1.1, highpass(grains, 2500) * 0.35)
    thud = osc(sweep(110 * low, 38, min(d, 0.35)), min(d, 0.35)) * env(min(d, 0.35), decay=0.09) * 1.1
    pings = [at(d, clang(float(rng.uniform(180, 900)) * low, 0.3, 0.22), float(rng.uniform(0, d * 0.4))) for _ in range(4)]
    return mix(body, thud, *pings) * vol


def glass(d=0.7, vol=1.0):
    """glass breaking: a sharp crack, then many little high pings falling"""
    crack = highpass(noise(0.04), 3500) * env(0.04, decay=0.008) * 1.2
    shards = [at(d, osc(float(rng.uniform(2500, 7500)), 0.08) * env(0.08, decay=0.015) * float(rng.uniform(0.08, 0.25)), float(rng.uniform(0.01, d * 0.8)) ** 1.3) for _ in range(28)]
    tinkle = highpass(noise(d), 5000) * np.exp(-t_(d) / (d * 0.3)) * 0.25
    return mix(crack, tinkle, *shards) * vol


def tyre_thump(d=0.4, vol=1.0):
    """hitting rubber: a soft low bounce"""
    return mix(osc(sweep(140, 60, d), d) * env(d, decay=0.08) * 1.0, lowpass(noise(d), 600) * env(d, decay=0.05) * 0.5, osc(sweep(90, 160, 0.15), 0.15, "tri") * env(0.15, decay=0.05) * 0.2) * vol


def skid(d, vol=1.0, f=2200):
    """tyres squealing: a narrow wobbling band of noise"""
    t = t_(d)
    n = noise(d)
    band = highpass(lowpass(n, f * 1.3), f * 0.75)
    wob = 0.65 + 0.35 * np.sin(2 * np.pi * (7 + 3 * np.sin(t * 2)) * t)
    tone = osc(f * 0.5 * (1 + 0.04 * np.sin(2 * np.pi * 9 * t)), d, "tri") * 0.25
    return mix(band * 1.6, tone) * wob * env(d, a=0.03, decay=d * 0.5, sustain=0.4, release=0.12) * vol


def crowd(d, vol=1.0, k=1.0):
    """a crowd cheering: a roar of band-limited noise under many voices that swell and fall"""
    n = int(SR * d)
    swell = np.sin(np.linspace(0, np.pi, n)) ** 0.7
    roar = highpass(lowpass(noise(d), 2600), 250) * 0.9
    voices = []
    for _ in range(int(26 * k)):
        vd = float(rng.uniform(0.4, d * 0.9))
        f0 = float(rng.uniform(170, 420))
        tt = t_(vd)
        f = f0 * (1 + 0.25 * np.sin(np.pi * tt / vd)) * (1 + 0.02 * np.sin(2 * np.pi * float(rng.uniform(4, 7)) * tt))
        v = lowpass(osc(f, vd, "saw"), float(rng.uniform(900, 1800))) * np.sin(np.linspace(0, np.pi, len(tt))) ** 1.5 * float(rng.uniform(0.04, 0.1))
        voices.append(at(d, v, float(rng.uniform(0, d - vd))))
    whistle = at(d, osc(sweep(1800, 2600, 0.5), 0.5) * env(0.5, a=0.05, decay=0.3) * 0.08, float(rng.uniform(0.1, d * 0.5)))
    return mix(roar * swell, *voices, whistle) * vol


def ooh(d=1.4, vol=1.0):
    """the crowd's "ooh": many low voices gliding up then down, dark like an oo vowel"""
    voices = []
    for _ in range(18):
        f0 = float(rng.uniform(150, 280))
        f = f0 * (1 + 0.35 * np.sin(np.pi * np.linspace(0, 1, int(SR * d))) ** 1.2)
        voices.append(lowpass(osc(f, d, "saw"), 650) * float(rng.uniform(0.05, 0.1)))
    breath = lowpass(highpass(noise(d), 200), 900) * 0.35
    return mix(*voices, breath) * np.sin(np.linspace(0, np.pi, int(SR * d))) ** 1.2 * vol


def siren(d, f0=600, f1=900, rate=3.0, vol=1.0):
    t = t_(d)
    f = f0 + (f1 - f0) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * rate * t)))
    return lowpass(drive(osc(f, d, "saw") * 0.6, 1.6), 3000) * env(d, a=0.01, release=0.05) * vol


def diesel(d, f0, f1, vol=1.0):
    """a big diesel revving: low lumpy saw through drive with a rattle of noise"""
    t = t_(d)
    f = f0 * (f1 / f0) ** (t / d)
    lump = 0.7 + 0.3 * np.sign(np.sin(2 * np.pi * np.cumsum(f * 0.5) / SR))
    body = drive(saw2(f, d, 0.02) * lump, 2.6)
    return mix(lowpass(body, 900) * 0.8, lowpass(noise(d), 400) * 0.4 * lump) * env(d, a=0.05, decay=d * 0.6, sustain=0.5, release=0.1) * vol


def fire_whoosh(d, vol=1.0):
    """a gas flame roaring up and crackling"""
    n = int(SR * d)
    roar = lowpass(noise(d), 700) * np.sin(np.linspace(0, np.pi, n)) ** 0.6
    hiss = highpass(noise(d), 3000) * env(d, a=0.05, decay=d * 0.4) * 0.3
    cr = [at(d, highpass(noise(0.01), 2000) * float(rng.uniform(0.2, 0.5)), float(rng.uniform(0, d - 0.02))) for _ in range(30)]
    return mix(roar * 1.1, hiss, *cr) * vol


def fx():
    S = {}
    # ui and flow
    S["tap"] = mix(blip(88, 0.035, "sine", 0.6), clang(1400, 0.06, 0.15))
    S["select"] = mix(clang(520, 0.25, 0.5), osc(sweep(120, 60, 0.15), 0.15) * env(0.15, decay=0.05) * 0.6, whoosh(0.2, 1500, 7000, 0.2))
    S["count"] = mix(clang(330, 0.35, 0.7), boom(0.3, 120, 50, 0.6), osc(mtof(76), 0.2) * env(0.2, decay=0.06) * 0.3)
    d = 1.2
    S["go"] = mix(diesel(0.9, 45, 140, 0.6), at(d, crumple(0.6, 0.9), 0.05), boom(0.6, 110, 35, 0.9), at(d, chord([64, 71, 76], 0.5, "saw", 2400, 0.35), 0.05))
    d = 1.7
    S["start"] = mix(riser(0.75, 250, 6000, 0.45), at(d, braam(40, 1.0, 0.8), 0.72), at(d, crumple(0.6, 0.8), 0.72), at(d, highpass(noise(0.9), 4800) * env(0.9, decay=0.35) * 0.35, 0.72))
    d = 2.0
    S["next"] = mix(riser(0.9, 300, 8000, 0.5), at(d, braam(43, 1.1, 0.85), 0.86), at(d, diesel(0.9, 50, 130, 0.5), 0.84), at(d, highpass(noise(1.0), 4800) * env(1.0, decay=0.4) * 0.35, 0.86))
    S["whoosh"] = whoosh(0.6, 250, 6000, 0.85)
    # contact
    S["hit_light"] = mix(crumple(0.3, 0.6, 1.3), tyre_thump(0.25, 0.5))
    S["hit_med"] = mix(crumple(0.55, 1.0), boom(0.35, 120, 45, 0.6), at(0.6, glass(0.4, 0.15), 0.02))
    d = 0.9
    S["hit_heavy"] = mix(crumple(0.8, 1.3, 0.8), boom(0.6, 100, 30, 1.1), at(d, glass(0.6, 0.3), 0.03), clang(150, 0.7, 0.5))
    d = 1.2
    S["tbone"] = mix(crumple(1.0, 1.4, 0.7), boom(0.8, 90, 26, 1.3), at(d, glass(0.8, 0.45), 0.02), clang(120, 0.9, 0.5), whoosh(0.4, 300, 3000, 0.3))
    S["wall"] = mix(crumple(0.35, 0.7, 1.1), osc(sweep(90, 40, 0.25), 0.25) * env(0.25, decay=0.06) * 0.6)
    d = 0.6
    S["scrape"] = mix(highpass(crunch(d, 6500, 1600), 1400) * env(d, a=0.02, decay=0.25) * 0.8, clang(1100, 0.4, 0.2), skid(d, 0.2, 1500))
    S["tyres"] = tyre_thump(0.45, 1.0)
    S["metal"] = mix(clang(float(rng.uniform(260, 340)), 0.6, 0.9), osc(sweep(130, 60, 0.15), 0.15) * env(0.15, decay=0.04) * 0.5)
    S["glass"] = glass(0.8, 1.0)
    d = 1.0
    S["part"] = mix(clang(380, 0.5, 0.6), at(d, clang(520, 0.35, 0.4), 0.22), at(d, clang(300, 0.4, 0.35), 0.45), at(d, tyre_thump(0.2, 0.3), 0.6), crumple(0.25, 0.4, 1.4))
    # wrecks and explosions
    d = 2.0
    S["wreck"] = mix(crumple(0.9, 1.2, 0.8), boom(1.2, 110, 25, 1.4), at(d, glass(0.8, 0.35), 0.05),
                     at(d, lowpass(noise(1.2), 800) * env(1.2, a=0.05, decay=0.5) * 0.6, 0.15), at(d, fire_whoosh(1.2, 0.35), 0.3),
                     *[at(d, clang(float(rng.uniform(300, 1200)), 0.25, 0.15), float(rng.uniform(0.2, 1.2))) for _ in range(5)])
    d = 1.8
    S["takedown"] = mix(boom(0.8, 140, 40, 0.9), at(d, chord([64, 68, 71, 76], 0.9, "saw", 3200, 0.45), 0.05), at(d, braam(40, 1.2, 0.6), 0.05),
                        at(d, highpass(noise(1.2), 5000) * env(1.2, decay=0.4) * 0.3, 0.05))
    d = 1.6
    S["boom"] = mix(boom(1.0, 150, 28, 1.4), highpass(noise(0.5), 1500) * env(0.5, decay=0.1) * 0.8, at(d, lowpass(noise(1.3), 600) * env(1.3, a=0.03, decay=0.5) * 0.7, 0.05),
                    *[at(d, clang(float(rng.uniform(400, 1500)), 0.2, 0.12), float(rng.uniform(0.1, 0.8))) for _ in range(4)])
    d = 2.6
    S["boom_big"] = mix(boom(1.6, 120, 18, 1.6), highpass(noise(0.7), 1200) * env(0.7, decay=0.15) * 0.9, at(d, lowpass(noise(2.2), 450) * env(2.2, a=0.05, decay=0.9) * 0.9, 0.05),
                        at(d, fire_whoosh(1.6, 0.4), 0.2), *[at(d, clang(float(rng.uniform(300, 1400)), 0.3, 0.15), float(rng.uniform(0.2, 1.4))) for _ in range(7)])
    S["fall"] = mix(whoosh(1.0, 200, 2500, 0.7), at(1.4, crumple(0.4, 0.6, 0.7), 0.95), at(1.4, boom(0.5, 80, 30, 0.6), 0.95))
    d = 1.6
    S["splash"] = mix(lowpass(noise(d), 2400) * env(d, a=0.01, decay=0.35) * 0.9, highpass(noise(0.6), 3000) * env(0.6, decay=0.15) * 0.5, boom(0.4, 90, 40, 0.5),
                      *[at(d, osc(sweep(float(rng.uniform(400, 900)), float(rng.uniform(1000, 1800)), 0.05), 0.05) * env(0.05, decay=0.02) * 0.2, float(rng.uniform(0.2, 1.2))) for _ in range(14)])
    d = 1.8
    S["sizzle"] = mix(highpass(noise(d), 2500) * env(d, a=0.02, decay=0.7) * 0.7, fire_whoosh(d, 0.6), boom(0.5, 70, 30, 0.6))
    # pickups and moves
    S["pick_repair"] = mix(echo(mix(*[at(0.5, mix(clang(mtof(m), 0.2, 0.3), osc(mtof(m), 0.25) * env(0.25, decay=0.08) * 0.35), i * 0.07) for i, m in enumerate([72, 76, 79, 84])]), 0.08, 0.3, 2),
                           osc(sweep(300, 900, 0.35), 0.35, "tri") * env(0.35, a=0.05, decay=0.15) * 0.15)
    S["pick_nitro"] = mix(highpass(noise(0.5), 3000) * env(0.5, a=0.01, decay=0.18) * 0.6, osc(sweep(400, 1800, 0.4), 0.4, "saw") * env(0.4, decay=0.15) * 0.2, at(0.6, blip(88, 0.1, "tri", 0.4), 0.2))
    S["pick_armor"] = mix(clang(200, 0.6, 0.9), at(0.7, clang(300, 0.5, 0.6), 0.1), echo(chord([67, 71, 74], 0.4, "saw", 2600, 0.3), 0.1, 0.3, 2))
    S["pick_power"] = mix(diesel(0.6, 70, 220, 0.7), at(0.8, chord([64, 70, 76], 0.4, "saw", 3000, 0.35), 0.15), boom(0.4, 120, 50, 0.6))
    d = 1.1
    S["boost"] = mix(lowpass(noise(d), 1200) * env(d, a=0.02, decay=0.5) * 0.9, highpass(noise(0.5), 3500) * env(0.5, decay=0.15) * 0.5, diesel(d, 60, 200, 0.7), boom(0.4, 90, 40, 0.5))
    S["jump"] = mix(diesel(0.5, 80, 200, 0.6), whoosh(0.5, 300, 3000, 0.5))
    S["land"] = mix(osc(sweep(110, 40, 0.3), 0.3) * env(0.3, decay=0.08) * 1.0, crumple(0.3, 0.5, 1.0), lowpass(noise(0.3), 900) * env(0.3, decay=0.06) * 0.5)
    d = 1.0
    S["slam"] = mix(crumple(0.8, 1.4, 0.6), boom(0.8, 90, 24, 1.4), at(d, glass(0.6, 0.4), 0.02))
    S["skid"] = skid(0.9, 1.0)
    S["horn"] = horn(390, 0.45, 0.004, 1800, "saw") * 0.9
    S["spawn"] = mix(boom(0.5, 90, 35, 1.0), crumple(0.4, 0.7, 0.8), lowpass(noise(0.5), 900) * env(0.5, decay=0.12) * 0.5)
    # hazards
    S["fire"] = fire_whoosh(1.2, 1.0)
    d = 1.0
    S["crush"] = mix(clang(80, 0.9, 1.0), boom(0.7, 80, 25, 1.3), crumple(0.6, 1.0, 0.6), highpass(noise(0.2), 2000) * env(0.2, decay=0.05) * 0.5,
                     at(d, osc(sweep(300, 120, 0.4), 0.4, "saw") * env(0.4, decay=0.15) * 0.15, 0.05))
    d = 0.7
    S["spikes"] = mix(*[at(d, highpass(noise(0.03), 2500) * env(0.03, decay=0.008) * 0.8, i * 0.05) for i in range(10)], osc(sweep(900, 300, d), d, "saw") * env(d, decay=0.25) * 0.15, highpass(noise(d), 4000) * env(d, a=0.01, decay=0.2) * 0.4)
    d = 1.0
    S["ball"] = mix(clang(70, 0.9, 1.1), boom(0.8, 70, 22, 1.4), crumple(0.6, 1.0, 0.6), whoosh(0.4, 200, 1500, 0.4))
    S["rock_warn"] = mix(*[at(0.75, osc(sweep(950, 720, 0.14), 0.14, "tri") * env(0.14, a=0.01, decay=0.06) * 0.55, i * 0.2) for i in range(3)], whoosh(0.75, 200, 1500, 0.3))
    S["rock"] = mix(boom(0.9, 70, 22, 1.3), lowpass(crunch(0.5, 2200, 150), 2400) * env(0.5, decay=0.15) * 0.9,
                    *[at(0.9, lowpass(crunch(0.08, 1800, 200), 2000) * env(0.08, decay=0.02) * 0.4, float(rng.uniform(0.05, 0.5))) for _ in range(6)])
    # the hot bomb, the crown, the ring of fire
    S["bomb_tick"] = mix(highpass(noise(0.02), 3000) * env(0.02, decay=0.004) * 0.6, osc(2100, 0.05) * env(0.05, decay=0.012) * 0.45)
    S["bomb_you"] = mix(siren(1.0, 700, 1000, 4.0, 0.6), at(1.1, boom(0.4, 120, 50, 0.5), 0.0))
    S["bomb_pass"] = mix(whoosh(0.4, 600, 6000, 0.6), at(0.6, blip(84, 0.08, "tri", 0.45), 0.1), at(0.6, blip(91, 0.12, "tri", 0.45), 0.18), clang(400, 0.3, 0.3))
    d = 1.2
    S["crown_take"] = mix(*[at(d, chord(c, 0.3 if i < 2 else 0.8, "saw", 3400, 0.35), i * 0.12) for i, c in enumerate([[67, 71, 74], [69, 72, 76], [71, 74, 79]])], at(d, highpass(noise(0.8), 5000) * env(0.8, decay=0.3) * 0.25, 0.24))
    S["crown_lost"] = mix(blip(76, 0.1, "tri", 0.45), at(0.35, blip(69, 0.15, "tri", 0.45), 0.1))
    S["zone"] = mix(echo(mix(blip(84, 0.1, "tri", 0.5), at(0.3, blip(88, 0.12, "tri", 0.5), 0.1)), 0.1, 0.35, 3), whoosh(0.5, 400, 4000, 0.3))
    d = 1.8
    S["ring_fire"] = mix(fire_whoosh(d, 1.0), at(d, braam(38, 1.2, 0.6), 0.1), boom(0.6, 80, 30, 0.7))
    # rules
    S["lap"] = mix(chord([76, 83], 0.35, "saw", 3000, 0.4), clang(660, 0.3, 0.3), whoosh(0.4, 900, 6000, 0.3))
    S["finish"] = mix(whoosh(0.8, 500, 7000, 0.6), echo(chord([74, 78, 81], 0.3, "saw", 3600, 0.45), 0.11, 0.3, 3))
    d = 2.4
    S["win"] = mix(*[at(d, chord(c, 0.4 if i < 3 else 1.4, "saw", 3400, 0.42), i * 0.15) for i, c in enumerate([[64, 68, 71], [66, 69, 73], [68, 71, 76], [71, 76, 80]])],
                   at(d, boom(0.6, 110, 40, 0.6), 0.45), at(d, crowd(1.9, 0.45, 0.7), 0.4), at(d, highpass(noise(1.4), 4800) * env(1.4, a=0.05, decay=0.5) * 0.25, 0.45))
    d = 2.2
    S["fail"] = mix(osc(sweep(400, 45, 1.4), 1.4, "saw") * env(1.4, decay=0.6) * 0.3, diesel(1.3, 110, 30, 0.6), at(d, braam(36, 1.4, 0.6), 0.1), boom(0.9, 90, 22, 0.8))
    d = 1.0
    S["low_hp"] = mix(osc(sweep(70, 50, 0.14), 0.14) * env(0.14, decay=0.05) * 0.9, at(d, osc(sweep(65, 45, 0.14), 0.14) * env(0.14, decay=0.05) * 0.7, 0.2), at(d, blip(57, 0.1, "square", 0.08), 0.0))
    # the Juggernauts
    d = 2.0
    S["boss_roar"] = mix(diesel(d, 32, 90, 1.0), at(d, horn(160, 1.2, 0.002, 900, "saw") * 0.6, 0.5), lowpass(noise(d), 500) * env(d, a=0.2, decay=0.8) * 0.5, clang(60, 1.4, 0.4))
    S["boss_aim"] = mix(*[at(1.0, siren(0.18, 1100, 1100, 1.0, 0.5), i * 0.26) for i in range(3)], osc(sweep(80, 120, 1.0), 1.0, "saw") * env(1.0, a=0.2, release=0.2) * 0.15)
    d = 1.6
    S["boss_charge"] = mix(diesel(d, 40, 160, 1.1), at(d, horn(140, 0.8, 0.0, 900, "saw") * 0.5, 0.0), lowpass(noise(d), 700) * env(d, a=0.1, decay=0.8) * 0.5)
    d = 1.4
    S["boss_stun"] = mix(clang(110, 1.1, 1.0), boom(0.5, 100, 40, 0.8), osc(sweep(700, 260, 0.9), 0.9, "tri") * env(0.9, decay=0.4) * 0.3 * (0.7 + 0.3 * np.sin(t_(0.9) * 2 * np.pi * 14)),
                         *[at(d, osc(float(f), 0.25) * env(0.25, decay=0.08) * 0.15, 0.4 + i * 0.18) for i, f in enumerate([2400, 2900, 2600])])
    S["boss_hit"] = mix(clang(140, 0.7, 1.0), boom(0.5, 120, 40, 1.0), crumple(0.4, 0.7, 0.6))
    d = 3.0
    S["boss_down"] = mix(boom(1.8, 90, 16, 1.6), highpass(noise(1.0), 1400) * env(1.0, decay=0.3) * 0.7, diesel(1.6, 90, 25, 0.6),
                         *[at(d, clang(float(rng.uniform(90, 500)), 0.6, 0.3), float(rng.uniform(0.05, 1.2))) for _ in range(7)],
                         at(d, braam(40, 1.6, 0.7), 0.6), at(d, crowd(2.0, 0.5, 0.8), 0.9))
    # the crowd and the world
    S["crowd_cheer"] = crowd(2.2, 1.0, 1.0)
    S["crowd_ooh"] = ooh(1.4, 1.0)
    d = 3.0
    S["crowd_amb"] = mix(highpass(lowpass(noise(d), 1500), 200) * 0.5, *[at(d, lowpass(osc(float(rng.uniform(160, 320)), 0.5, "saw"), 900) * np.sin(np.linspace(0, np.pi, int(SR * 0.5))) * 0.05, float(rng.uniform(0, 2.4))) for _ in range(10)]) * np.sin(np.linspace(0, np.pi, int(SR * d))) ** 1.2
    d = 2.6
    S["amb_wind"] = lowpass(highpass(noise(d), 400), 2800) * np.sin(np.linspace(0, np.pi, int(SR * d))) ** 1.5 * 0.7
    d = 3.0
    rum = mix(lowpass(noise(2.8), 180) * 1.2, osc(sweep(48, 34, 2.8), 2.8) * 0.5) * np.sin(np.linspace(0, np.pi, int(SR * 2.8))) ** 1.3 * 1.4
    S["thunder"] = mix(highpass(noise(0.15), 1500) * env(0.15, decay=0.04) * 0.6, at(d, rum, 0.1), at(d, lowpass(crunch(1.2, 900, 60), 900) * env(1.2, a=0.05, decay=0.5) * 0.5, 0.15))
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
        mp3 = os.path.join(out, f"sfx_rustbowl_{name}.mp3")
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
