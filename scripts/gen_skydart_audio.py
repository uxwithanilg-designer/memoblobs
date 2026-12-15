"""Skydart sound effects: original synth sounds made from oscillators, filtered noise and bell partials — the menu taps
and stings, the 3-2-1-FLY countdown, glints (a sparkly chime), clocks, gust orbs, hearts, rings (a bright ting with a
whoosh) and ring streaks, slalom gates and misses, near misses, the boost, entering a wind stream, riding an updraft,
the stall warning, paper scraping a wall and bouncing off the ground, crumpling into an obstacle and the big crumple
when the hearts run out, falling rocks, geysers, lava jets, spore puffs, the lightning warning and strike, a flock of
birds, the storm's roar and its warning, the Origami Dragon (its roar, fireballs, runes, being torn, its fall), places
won and lost in a race, the low-time tick, the finish chime, win and fail stings, the stage-start and next-stage
stings, the climb into the clouds, and ambience (wind, birdsong, waves, thunder). The music is played live in the
browser (src/skydart/music.ts), so there are no music files.

usage: python scripts/gen_skydart_audio.py [out=public/audio/arcade]   (needs numpy and ffmpeg)
  Files: sfx_skydart_<name>.mp3
"""
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_honk_audio import SR, at, crunch, echo, env, highpass, lowpass, mix, noise, osc, sweep, t_  # noqa: E402
from gen_codefall_audio import blip, boom, braam, chord, mtof, riser, whoosh  # noqa: E402

rng = np.random.default_rng(20261215)


def chime(m, d=0.8, vol=1.0, bright=1.0):
    """a bell: a few inharmonic partials ringing down"""
    f = mtof(m)
    parts = [osc(f * r, d) * env(d, decay=d * (0.35 / (1 + i * 0.7))) * (a * (bright if i else 1)) for i, (r, a) in enumerate([(1, 0.7), (2.0, 0.3), (2.76, 0.18), (5.4, 0.08)])]
    return mix(*parts) * vol


def sparkle(d=0.6, n=10, lo=3000, hi=9000, vol=0.4):
    """tiny high pings scattered in time"""
    return mix(*[at(d, osc(float(rng.uniform(lo, hi)), 0.07) * env(0.07, decay=0.015) * float(rng.uniform(0.3, 1.0)), float(rng.uniform(0, d * 0.7))) for _ in range(n)]) * vol


def crumple(d, vol=1.0, low=1.0):
    """paper crumpling: a dense crackle of bright noise grains with a soft body"""
    k = int(SR * d)
    grains = noise(d) * (rng.uniform(0, 1, k) > 0.8) * np.exp(-t_(d) / (d * 0.4))
    body = mix(highpass(grains, 1800) * 1.2, lowpass(grains, 1200) * 0.5 * low)
    thud = osc(sweep(160 * low, 70, min(d, 0.2)), min(d, 0.2)) * env(min(d, 0.2), decay=0.05) * 0.5
    return mix(body, thud) * vol


def flap(d=0.6, rate=9, vol=0.6):
    """wings flapping: pulses of low noise"""
    t = t_(d)
    p = (np.sin(2 * np.pi * rate * t) > 0.3).astype(float)
    return lowpass(noise(d), 1400) * p * env(d, a=0.02, decay=d * 0.6, sustain=0.3, release=0.1) * vol


def chirp(f0, f1, d=0.08, vol=0.3):
    return osc(sweep(f0, f1, d), d) * env(d, a=0.005, decay=d * 0.5) * vol


def fx():
    S = {}
    # menus and flow
    S["tap"] = mix(blip(84, 0.05, "tri", 0.5), highpass(noise(0.02), 4000) * env(0.02, decay=0.005) * 0.2)
    S["select"] = mix(blip(79, 0.06, "tri", 0.45), at(0.2, blip(86, 0.09, "tri", 0.45), 0.06))
    S["buy"] = mix(chime(84, 0.6, 0.6), at(0.8, chime(91, 0.6, 0.5), 0.1), sparkle(0.7, 12, vol=0.3))
    S["count"] = mix(chime(76, 0.35, 0.7), whoosh(0.3, 600, 3000, 0.15))
    S["go"] = mix(chord([72, 76, 79, 84], 0.7, "saw", 3800, 0.4), whoosh(0.8, 300, 7000, 0.7), sparkle(0.8, 14, vol=0.3))
    d = 2.4
    S["start"] = mix(riser(1.1, 300, 6000, 0.35), at(d, braam(40, 1.2, 0.5), 1.0), at(d, chord([64, 71, 76], 1.2, "saw", 3200, 0.4), 1.0), at(d, highpass(noise(1.2), 4500) * env(1.2, decay=0.5) * 0.3, 1.0))
    d = 2.0
    S["next"] = mix(whoosh(1.0, 300, 6000, 0.6), at(d, chord([67, 74, 79], 1.0, "saw", 3600, 0.4), 0.55), at(d, sparkle(1.0, 16, vol=0.35), 0.55), at(d, chime(91, 0.9, 0.4), 0.6))
    S["whoosh"] = whoosh(0.7, 300, 5000, 0.9)
    S["climb"] = mix(whoosh(1.4, 200, 4000, 0.9), riser(1.4, 400, 5000, 0.3), at(1.6, sparkle(0.6, 8, vol=0.3), 0.9))
    # pickups
    S["glint"] = mix(chime(88, 0.35, 0.6, 1.4), sparkle(0.3, 5, 5000, 10000, 0.25))
    S["clock"] = mix(*[at(0.6, osc(2200, 0.03) * env(0.03, decay=0.008) * 0.5, i * 0.12) for i in range(2)], at(0.6, chime(81, 0.5, 0.5), 0.22))
    S["gust"] = mix(whoosh(0.6, 400, 5000, 0.7), osc(sweep(300, 900, 0.5), 0.5, "tri") * env(0.5, a=0.05, decay=0.3) * 0.2)
    S["heart"] = mix(chime(76, 0.6, 0.5), at(0.9, chime(83, 0.6, 0.5), 0.1), at(0.9, chime(88, 0.7, 0.45), 0.2))
    S["ring"] = mix(chime(93, 0.6, 0.7, 1.2), whoosh(0.4, 900, 7000, 0.45), osc(sweep(1200, 2400, 0.15), 0.15, "tri") * env(0.15, decay=0.06) * 0.15)
    S["ring_miss"] = mix(osc(sweep(300, 160, 0.3), 0.3, "square") * env(0.3, decay=0.1) * 0.12, lowpass(noise(0.2), 800) * env(0.2, decay=0.05) * 0.3)
    S["streak"] = mix(*[at(0.9, chime(m, 0.4, 0.45), i * 0.07) for i, m in enumerate([79, 83, 86, 91, 95])], sparkle(0.9, 12, vol=0.3))
    S["gate"] = mix(blip(86, 0.06, "tri", 0.45), at(0.25, blip(93, 0.1, "tri", 0.35), 0.05), whoosh(0.25, 1500, 6000, 0.2))
    S["gate_miss"] = mix(osc(220, 0.25, "square") * env(0.25, decay=0.1) * 0.12, at(0.4, osc(180, 0.2, "square") * env(0.2, decay=0.08) * 0.12, 0.12))
    S["near"] = mix(whoosh(0.35, 1200, 9000, 0.7), sparkle(0.35, 6, 4000, 9000, 0.25))
    # flight
    d = 0.9
    S["boost"] = mix(whoosh(d, 200, 6000, 0.9), osc(sweep(160, 520, d), d, "saw") * env(d, a=0.05, decay=0.5) * 0.12, lowpass(noise(d), 600) * env(d, a=0.02, decay=0.5) * 0.4)
    S["wind_in"] = mix(whoosh(1.0, 150, 3000, 1.0), lowpass(noise(1.0), 400) * env(1.0, a=0.1, decay=0.6) * 0.6)
    S["draft"] = mix(whoosh(1.2, 200, 2500, 0.6), osc(sweep(200, 500, 1.2), 1.2, "tri") * env(1.2, a=0.3, decay=0.6) * 0.12, sparkle(1.0, 6, 3000, 6000, 0.2))
    t = t_(0.6)
    S["stall"] = mix(highpass(noise(0.6), 2000) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 22 * t))) * env(0.6, decay=0.3) * 0.5, osc(sweep(500, 300, 0.6), 0.6, "tri") * env(0.6, decay=0.3) * 0.15)
    S["scrape"] = mix(highpass(lowpass(noise(0.4), 5000), 1500) * env(0.4, a=0.01, decay=0.2) * 0.8, crumple(0.25, 0.4))
    S["bounce"] = mix(osc(sweep(180, 80, 0.2), 0.2) * env(0.2, decay=0.06) * 0.7, lowpass(noise(0.15), 1500) * env(0.15, decay=0.04) * 0.4)
    S["crash"] = mix(crumple(0.7, 1.2), boom(0.4, 120, 50, 0.5), whoosh(0.3, 3000, 800, 0.3))
    d = 1.6
    S["crumple"] = mix(crumple(1.2, 1.4, 1.2), boom(0.8, 90, 30, 0.8), at(d, osc(sweep(500, 90, 1.0), 1.0, "saw") * env(1.0, decay=0.5) * 0.15, 0.2))
    # hazards
    S["rock_fall"] = mix(lowpass(crunch(1.0, 1200, 80), 1400) * env(1.0, a=0.1, decay=0.6) * 0.8, osc(sweep(60, 40, 1.0), 1.0) * env(1.0, a=0.2, decay=0.6) * 0.4)
    S["rock"] = mix(boom(0.8, 80, 25, 1.2), lowpass(crunch(0.5, 2200, 150), 2400) * env(0.5, decay=0.15) * 0.8)
    S["geyser"] = mix(lowpass(noise(1.1), 2500) * env(1.1, a=0.03, decay=0.6) * 0.9, highpass(noise(1.1), 4000) * env(1.1, a=0.02, decay=0.4) * 0.3, boom(0.3, 120, 60, 0.4))
    S["lava"] = mix(lowpass(noise(1.1), 900) * env(1.1, a=0.03, decay=0.6) * 1.0, *[at(1.1, osc(float(rng.uniform(80, 240)), 0.06) * env(0.06, decay=0.02) * 0.3, float(rng.uniform(0, 0.8))) for _ in range(10)], boom(0.4, 90, 40, 0.6))
    S["spores"] = mix(lowpass(noise(0.8), 1800) * env(0.8, a=0.05, decay=0.4) * 0.6, sparkle(0.8, 8, 1500, 4000, 0.25))
    t = t_(1.0)
    S["bolt_warn"] = mix(highpass(noise(1.0), 2500) * (rng.uniform(0, 1, len(t)) > 0.86) * np.linspace(0.2, 1, len(t)) * 0.7, osc(sweep(200, 900, 1.0), 1.0, "saw") * np.linspace(0.02, 0.12, len(t)))
    d = 2.2
    rum = mix(lowpass(noise(2.0), 200) * 1.2, osc(sweep(50, 34, 2.0), 2.0) * 0.5) * np.sin(np.linspace(0, np.pi, int(SR * 2.0))) ** 1.3
    S["bolt"] = mix(highpass(noise(0.12), 1200) * env(0.12, decay=0.03) * 1.2, boom(0.5, 140, 40, 0.9), at(d, rum, 0.08))
    S["birds"] = mix(flap(0.7, 11, 0.5), *[at(0.8, chirp(float(rng.uniform(2500, 4200)), float(rng.uniform(1800, 3200)), 0.07, 0.3), float(rng.uniform(0, 0.6))) for _ in range(5)])
    # the storm
    d = 2.6
    S["storm"] = mix(lowpass(noise(d), 500) * np.sin(np.linspace(0, np.pi, int(SR * d))) ** 1.2 * 1.2, highpass(lowpass(noise(d), 2400), 600) * np.sin(np.linspace(0, np.pi, int(SR * d))) * 0.4)
    S["storm_near"] = mix(*[at(1.0, osc(sweep(700, 520, 0.18), 0.18, "tri") * env(0.18, a=0.01, decay=0.08) * 0.5, i * 0.25) for i in range(3)], lowpass(noise(1.0), 500) * env(1.0, a=0.1, decay=0.6) * 0.6)
    # the Origami Dragon
    d = 2.2
    S["dragon_roar"] = mix(osc(sweep(140, 70, d), d, "saw") * env(d, a=0.15, decay=1.2) * 0.35, lowpass(noise(d), 700) * env(d, a=0.2, decay=1.0) * 0.6, at(d, braam(36, 1.6, 0.5), 0.2), crumple(1.0, 0.4, 0.8))
    S["fire"] = mix(lowpass(noise(0.8), 1500) * env(0.8, a=0.05, decay=0.4) * 0.9, osc(sweep(300, 120, 0.6), 0.6, "saw") * env(0.6, decay=0.3) * 0.12, whoosh(0.6, 2000, 400, 0.4))
    S["rune"] = mix(*[at(0.9, chime(m, 0.5, 0.35), i * 0.05) for i, m in enumerate([84, 88, 91])], sparkle(0.8, 10, vol=0.25), osc(sweep(400, 1200, 0.6), 0.6, "sine") * env(0.6, a=0.1, decay=0.3) * 0.1)
    S["rune_hit"] = mix(chime(60, 1.0, 0.7, 0.6), crumple(0.6, 0.9), boom(0.5, 110, 45, 0.7), sparkle(0.6, 10, vol=0.3))
    S["rune_miss"] = mix(chime(64, 0.4, 0.3, 0.3), osc(sweep(500, 250, 0.3), 0.3, "tri") * env(0.3, decay=0.1) * 0.12)
    d = 3.2
    S["dragon_down"] = mix(osc(sweep(160, 40, 2.2), 2.2, "saw") * env(2.2, a=0.05, decay=1.2) * 0.3, crumple(2.0, 1.2, 0.9), boom(1.6, 80, 18, 1.3), at(d, braam(40, 1.6, 0.6), 0.5), at(d, chord([67, 71, 74, 79], 1.6, "saw", 3600, 0.4), 1.2), at(d, sparkle(1.4, 20, vol=0.35), 1.2))
    # race and clock
    S["place_up"] = mix(blip(79, 0.07, "tri", 0.45), at(0.3, blip(86, 0.12, "tri", 0.45), 0.08), whoosh(0.3, 1000, 6000, 0.25))
    S["place_down"] = mix(blip(74, 0.08, "tri", 0.4), at(0.3, blip(67, 0.14, "tri", 0.4), 0.09))
    S["low_time"] = mix(osc(1500, 0.06, "square") * env(0.06, decay=0.02) * 0.25, osc(3000, 0.03) * env(0.03, decay=0.01) * 0.2)
    S["low_heart"] = mix(osc(sweep(70, 50, 0.14), 0.14) * env(0.14, decay=0.05) * 0.9, at(0.5, osc(sweep(65, 45, 0.14), 0.14) * env(0.14, decay=0.05) * 0.7, 0.2))
    # results
    S["finish"] = mix(whoosh(0.8, 500, 7000, 0.6), echo(chord([74, 79, 83], 0.3, "saw", 3600, 0.45), 0.11, 0.3, 3), sparkle(0.8, 12, vol=0.3))
    d = 2.6
    S["win"] = mix(*[at(d, chord(c, 0.4 if i < 3 else 1.4, "saw", 3600, 0.42), i * 0.15) for i, c in enumerate([[67, 71, 74], [69, 72, 76], [71, 74, 79], [72, 76, 79, 84]])],
                   at(d, chime(96, 1.2, 0.4), 0.45), at(d, sparkle(1.6, 24, vol=0.35), 0.45), at(d, highpass(noise(1.4), 4800) * env(1.4, a=0.05, decay=0.5) * 0.2, 0.45))
    d = 2.2
    S["fail"] = mix(osc(sweep(500, 90, 1.4), 1.4, "tri") * env(1.4, decay=0.6) * 0.3, crumple(0.9, 0.7), at(d, braam(38, 1.3, 0.5), 0.15), at(d, chime(55, 1.2, 0.4, 0.4), 0.3))
    # ambience
    d = 2.8
    S["amb_wind"] = lowpass(highpass(noise(d), 300), 2200) * np.sin(np.linspace(0, np.pi, int(SR * d))) ** 1.5 * 0.7
    S["amb_birds"] = mix(*[at(2.4, chirp(float(rng.uniform(2600, 4500)), float(rng.uniform(2000, 3800)), float(rng.uniform(0.05, 0.12)), 0.25), float(rng.uniform(0, 2.0))) for _ in range(9)])
    d = 3.0
    S["amb_water"] = lowpass(noise(d), 900) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.5 * t_(d))) * np.sin(np.linspace(0, np.pi, int(SR * d))) * 0.8
    S["thunder"] = mix(highpass(noise(0.15), 1500) * env(0.15, decay=0.04) * 0.6, at(2.6, rum, 0.1))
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
        mp3 = os.path.join(out, f"sfx_skydart_{name}.mp3")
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
