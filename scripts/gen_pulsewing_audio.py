"""Pulsewing GP sound effects: original synth sounds made from oscillators, filtered noise and drive — jet and hover
sounds (boost thrust, pad and arch surges, barrel-roll whooshes, slipstream rush), energy pickups (orb pings, cell
charge chimes, the "energy full" sting), PERFECT roll chimes, metal scrapes and clangs, knocks and crashes with
explosions, hull damage and repairs, lava geysers, rock warnings and impacts, crushers, laser fences, mines,
checkpoints and the knockout warning, laps and the final-lap braam, overtakes, finish and win fanfares, the fail
power-down, stage-start and next-stage stings (riser + braam + boom), the Titan (roar, core hits, shots, bounces, its
fall), thunder for the storm worlds, and the world around you (wind, far rumbles, hum, distant jets). The music is
composed live in the browser (src/pulsewing/music.ts), so there are no music files.

usage: python scripts/gen_pulsewing_audio.py [out=public/audio/arcade]   (needs numpy and ffmpeg)
  Files: sfx_pulsewing_<name>.mp3
"""
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_honk_audio import SR, at, crunch, echo, env, highpass, lowpass, mix, noise, osc, sweep, t_  # noqa: E402
from gen_codefall_audio import blip, boom, braam, chord, drive, mtof, riser, saw2, square, whoosh, zap  # noqa: E402

rng = np.random.default_rng(20261213)


def jet(d, f0, f1, vol=1.0, bright=1.0):
    """a jet surge: a rising turbine tone under a roaring band of noise"""
    k = int(SR * d)
    f = np.linspace(f0, f1, k)
    tone = saw2(f, d, 0.012) * 0.35
    n = noise(d)
    roar = np.zeros(k)
    seg = 10
    for i in range(seg):
        a, b = i * k // seg, (i + 1) * k // seg
        fc = (400 + 2600 * bright) * (0.4 + i / seg)
        roar[a:b] = highpass(lowpass(n[a:b], fc), fc * 0.25)
    return mix(lowpass(tone, 1600 + 1600 * bright), roar * 0.8) * env(d, a=0.04, decay=d * 0.55) * vol


def clang(f, d=0.5, vol=1.0):
    """a metal hit: inharmonic partials that ring and fade"""
    parts = [osc(f * r, d) * env(d, decay=d * (0.35 / (1 + i * 0.6))) * (0.6 / (1 + i)) for i, r in enumerate([1, 2.76, 5.4, 8.93])]
    return mix(*parts, highpass(noise(0.05), 3000) * env(0.05, decay=0.01) * 0.5) * vol


def chime(ms, gap=0.07, d=0.3, vol=0.6):
    def note(m):
        return mix(osc(mtof(m), d) * env(d, a=0.003, decay=d * 0.35) * vol, osc(mtof(m) * 3.01, d * 0.5) * env(d * 0.5, decay=0.03) * vol * 0.2)
    return echo(mix(*[at(gap * len(ms) + d, note(m), i * gap) for i, m in enumerate(ms)]), 0.09, 0.3, 3)


def rumble(d, vol=1.0):
    return mix(lowpass(noise(d), 180) * 1.2, osc(sweep(48, 34, d), d) * 0.5) * np.sin(np.linspace(0, np.pi, int(SR * d))) ** 1.3 * vol


def fx():
    S = {}
    S["tap"] = mix(blip(93, 0.035, "sine", 0.6), highpass(noise(0.02), 5000) * env(0.02, decay=0.004) * 0.3)
    S["select"] = mix(blip(81, 0.07, "tri", 0.7), at(0.2, blip(88, 0.1, "tri", 0.7), 0.06), whoosh(0.18, 2000, 9000, 0.25))
    S["count"] = echo(mix(osc(mtof(81), 0.22) * env(0.22, decay=0.08) * 0.7, osc(mtof(93), 0.12) * env(0.12, decay=0.03) * 0.25, clang(mtof(81) / 2, 0.2, 0.25)), 0.1, 0.25, 2)
    S["go"] = mix(echo(chord([81, 88, 93], 0.45, "saw", 4200, 0.45), 0.1, 0.3, 3), jet(0.8, 120, 420, 0.7), boom(0.5, 120, 45, 0.6))
    d = 1.5
    S["start"] = mix(riser(0.7, 300, 7000, 0.45), at(d, braam(45, 0.9, 0.7), 0.68), at(d, boom(0.6, 110, 38, 0.7), 0.68), at(d, chime([81, 88], 0.06, 0.3, 0.4), 0.7))
    d = 1.9
    S["next"] = mix(riser(0.85, 400, 9000, 0.5), at(d, braam(43, 1.0, 0.8), 0.82), at(d, jet(0.8, 90, 300, 0.6), 0.8), at(d, chime([86, 93], 0.08, 0.35, 0.45), 0.84))
    S["whoosh"] = whoosh(0.6, 250, 6000, 0.85)
    # speed: pads, arches and the boost itself
    S["pad"] = mix(jet(0.45, 200, 700, 0.7, 1.2), zap(300, 2200, 0.2, 0.35), at(0.5, blip(93, 0.08, "sine", 0.25), 0.15))
    S["arch"] = mix(jet(0.6, 160, 820, 0.8, 1.4), at(0.7, chime([88, 95], 0.05, 0.25, 0.35), 0.05), whoosh(0.5, 1500, 10000, 0.5))
    S["orb"] = mix(osc(mtof(96), 0.14) * env(0.14, decay=0.04) * 0.55, osc(mtof(103), 0.1) * env(0.1, decay=0.025) * 0.25)
    S["cell"] = chime([84, 91], 0.06, 0.22, 0.55)
    S["boost_ready"] = mix(chime([84, 88, 91, 96], 0.06, 0.25, 0.55), at(0.6, whoosh(0.3, 3000, 10000, 0.25), 0.18))
    d = 1.3
    S["boost"] = mix(jet(d, 90, 900, 1.0, 1.5), boom(0.6, 130, 45, 0.9), at(d, zap(500, 3600, 0.45, 0.35), 0.05), drive(osc(sweep(60, 160, 0.5), 0.5) * env(0.5, decay=0.25), 2) * 0.4)
    # a barrel roll: a whoosh that pans by itself through a quick spin, with an air flutter
    d = 0.5
    flutter = 0.6 + 0.4 * np.sin(t_(d) * 2 * np.pi * 22)
    S["roll"] = mix(whoosh(d, 500, 7000, 0.9) * flutter, osc(sweep(300, 900, d), d, "tri") * env(d, a=0.05, decay=0.2) * 0.2)
    S["perfect"] = mix(chime([88, 92, 95, 100], 0.05, 0.35, 0.6), jet(0.7, 200, 900, 0.5, 1.3), at(0.9, highpass(noise(0.5), 6000) * env(0.5, a=0.05, decay=0.2) * 0.2, 0.15))
    S["slip"] = mix(whoosh(0.7, 250, 2200, 0.55), osc(sweep(260, 520, 0.6), 0.6, "tri") * env(0.6, a=0.2, release=0.2) * 0.2)
    # contact
    S["scrape"] = mix(highpass(crunch(0.35, 7000, 1800), 1500) * env(0.35, a=0.01, decay=0.16) * 0.9, clang(1300, 0.3, 0.25))
    S["bump"] = mix(clang(220, 0.4, 0.8), osc(sweep(150, 50, 0.2), 0.2) * env(0.2, decay=0.06) * 0.8, lowpass(crunch(0.16, 2400, 200), 2600) * env(0.16, decay=0.05) * 0.6)
    d = 0.9
    S["knock"] = mix(clang(160, 0.7, 1.0), boom(0.5, 140, 40, 0.9), whoosh(0.6, 400, 5000, 0.5), at(d, highpass(noise(0.3), 3000) * env(0.3, decay=0.08) * 0.5, 0.04))
    d = 1.3
    S["crash"] = mix(boom(1.0, 120, 28, 1.3), highpass(noise(0.6), 1800) * env(0.6, decay=0.15) * 0.8, clang(140, 0.9, 0.6),
                     at(d, lowpass(noise(0.9), 900) * env(0.9, a=0.05, decay=0.4) * 0.6, 0.1),
                     *[at(d, clang(float(rng.uniform(500, 1600)), 0.25, 0.18), float(rng.uniform(0.1, 0.7))) for _ in range(5)])
    S["respawn"] = mix(osc(sweep(220, 1400, 0.6), 0.6, "tri") * env(0.6, a=0.3, release=0.2) * 0.35, jet(0.7, 80, 240, 0.4), at(0.8, chime([91], 0.05, 0.2, 0.5), 0.55))
    S["hurt"] = mix(drive(square(sweep(mtof(74), mtof(62), 0.32), 0.32), 1.8) * env(0.32, a=0.005, decay=0.14) * 0.4, boom(0.35, 110, 45, 0.7), clang(330, 0.3, 0.3))
    S["repair"] = mix(chime([79, 86, 91], 0.07, 0.3, 0.55), osc(sweep(400, 1200, 0.4), 0.4, "tri") * env(0.4, a=0.1, decay=0.15) * 0.2, highpass(noise(0.4), 6000) * env(0.4, a=0.1, decay=0.15) * 0.12)
    d = 1.0
    S["strip"] = mix(osc(sweep(300, 900, d), d, "saw") * env(d, a=0.1, decay=0.4) * 0.12, whoosh(d, 800, 6000, 0.35), *[at(d, blip(96 + (i % 3) * 3, 0.05, "sine", 0.18), i * 0.08) for i in range(8)])
    d = 0.7
    S["slide"] = mix(highpass(noise(d), 2500) * env(d, a=0.05, decay=0.3) * 0.5 * (0.7 + 0.3 * np.sin(t_(d) * 2 * np.pi * 9)), osc(sweep(700, 400, d), d, "tri") * env(d, decay=0.3) * 0.15)
    S["near"] = mix(whoosh(0.3, 1500, 9500, 0.75), at(0.32, osc(sweep(1800, 900, 0.12), 0.12) * env(0.12, decay=0.04) * 0.2, 0.05))
    S["jump"] = mix(jet(0.5, 160, 520, 0.6, 1.2), osc(sweep(220, 800, 0.3), 0.3, "tri") * env(0.3, decay=0.15) * 0.4)
    S["land"] = mix(osc(sweep(120, 45, 0.25), 0.25) * env(0.25, decay=0.07), lowpass(noise(0.25), 1500) * env(0.25, decay=0.05) * 0.6, clang(260, 0.25, 0.25))
    # hazards
    d = 1.1
    S["geyser"] = mix(lowpass(noise(d), 900) * env(d, a=0.04, decay=0.5) * 0.9, highpass(noise(d), 2500) * env(d, a=0.1, decay=0.4) * 0.35, boom(0.5, 80, 30, 0.6),
                      *[at(d, osc(float(rng.uniform(120, 300)), 0.06) * env(0.06, decay=0.02) * 0.2, float(rng.uniform(0, 0.5))) for _ in range(8)])
    S["rock_warn"] = mix(*[at(0.75, osc(sweep(900, 700, 0.14), 0.14, "tri") * env(0.14, a=0.01, decay=0.06) * 0.55, i * 0.2) for i in range(3)], whoosh(0.75, 200, 1500, 0.3))
    S["rock"] = mix(boom(0.9, 70, 24, 1.3), lowpass(crunch(0.5, 2200, 150), 2400) * env(0.5, decay=0.15) * 0.9, *[at(0.9, lowpass(crunch(0.08, 1800, 200), 2000) * env(0.08, decay=0.02) * 0.4, float(rng.uniform(0.05, 0.5))) for _ in range(6)])
    S["crush"] = mix(clang(90, 0.8, 1.0), boom(0.6, 90, 30, 1.0), highpass(noise(0.2), 2000) * env(0.2, decay=0.05) * 0.5, drive(osc(sweep(400, 120, 0.15), 0.15, "saw") * env(0.15, decay=0.05), 2) * 0.3)
    S["laser"] = mix(drive(square(sweep(160, 140, 0.35), 0.35) * 0.5 + osc(2200, 0.35) * 0.12, 2.5) * env(0.35, a=0.005, decay=0.15) * 0.45, highpass(noise(0.35), 5000) * env(0.35, decay=0.06) * 0.3)
    S["mine"] = mix(boom(0.7, 170, 32, 1.2), highpass(noise(0.5), 1400) * env(0.5, decay=0.1) * 0.8, clang(600, 0.4, 0.3))
    # rules
    S["check"] = mix(chime([84, 88, 91, 96], 0.05, 0.3, 0.6), whoosh(0.4, 1200, 9000, 0.35))
    S["ko_warn"] = mix(*[at(0.9, osc(sweep(420, 330, 0.2), 0.2, "saw") * env(0.2, a=0.02, decay=0.1) * 0.5, i * 0.3) for i in range(3)])
    S["ko"] = mix(boom(0.8, 110, 30, 1.0), osc(sweep(900, 80, 0.8), 0.8, "saw") * env(0.8, decay=0.3) * 0.3, whoosh(0.6, 300, 4000, 0.5))
    S["lap"] = mix(chime([88, 93], 0.08, 0.35, 0.55), whoosh(0.5, 900, 8000, 0.4))
    d = 1.6
    S["final"] = mix(braam(43, 1.4, 0.9), at(d, braam(46, 1.0, 0.7), 0.42), riser(0.4, 1000, 9000, 0.3), at(d, chime([88, 95], 0.08, 0.4, 0.35), 0.45))
    S["overtake"] = mix(whoosh(0.4, 600, 7000, 0.65), at(0.45, blip(86, 0.08, "tri", 0.45), 0.13), at(0.45, blip(93, 0.1, "tri", 0.45), 0.2))
    S["lose_place"] = mix(blip(81, 0.09, "tri", 0.45), at(0.25, blip(74, 0.12, "tri", 0.45), 0.08))
    S["finish"] = mix(whoosh(0.8, 500, 8000, 0.6), echo(chord([86, 90, 93], 0.3, "saw", 4000, 0.45), 0.11, 0.3, 3))
    d = 2.2
    S["win"] = mix(*[at(d, chord(c, 0.45 if i < 3 else 1.3, "saw", 3800, 0.4), i * 0.15) for i, c in enumerate([[72, 76, 79], [74, 77, 81], [76, 79, 84], [79, 84, 88]])],
                   at(d, boom(0.6, 110, 40, 0.6), 0.45), at(d, highpass(lowpass(noise(1.3), 11000), 4000) * env(1.3, a=0.1, decay=0.4) * 0.22, 0.45))
    d = 2.0
    S["fail"] = mix(osc(sweep(500, 50, 1.4), 1.4, "saw") * env(1.4, decay=0.6) * 0.35, jet(1.2, 300, 60, 0.6, 0.6), at(d, braam(38, 1.4, 0.6), 0.1), boom(0.9, 90, 25, 0.8))
    # the Titan
    d = 1.6
    S["titan_roar"] = mix(drive(mix(saw2(sweep(62, 44, d), d, 0.02), saw2(sweep(93, 64, d), d, 0.015) * 0.6), 3.0) * env(d, a=0.15, decay=0.8) * 0.5,
                          lowpass(noise(d), 700) * env(d, a=0.1, decay=0.6) * 0.5, clang(70, 1.2, 0.4))
    S["titan_hit"] = mix(boom(0.5, 160, 55, 1.0), clang(240, 0.6, 0.7), osc(mtof(79), 0.4) * env(0.4, decay=0.08) * 0.35, zap(2600, 500, 0.2, 0.35))
    d = 2.6
    S["titan_down"] = mix(boom(1.5, 85, 20, 1.4), highpass(noise(1.0), 1500) * env(1.0, decay=0.3) * 0.6,
                          *[at(d, clang(float(rng.uniform(90, 400)), 0.6, 0.35), float(rng.uniform(0.05, 0.9))) for _ in range(6)],
                          at(d, braam(50, 1.4, 0.7), 0.6), at(d, chord([76, 80, 83], 1.3, "saw", 3400, 0.35), 0.95))
    S["titan_shot"] = mix(zap(1500, 200, 0.35, 0.7), whoosh(0.35, 800, 6000, 0.4), boom(0.3, 100, 45, 0.4))
    S["titan_bounce"] = mix(clang(420, 0.4, 0.7), osc(sweep(300, 900, 0.18), 0.18, "tri") * env(0.18, decay=0.07) * 0.4)
    d = 3.0
    S["thunder"] = mix(highpass(noise(0.15), 1500) * env(0.15, decay=0.04) * 0.6, at(d, rumble(2.8, 1.4), 0.1), at(d, lowpass(crunch(1.2, 900, 60), 900) * env(1.2, a=0.05, decay=0.5) * 0.5, 0.15))
    # the world around you (quiet, panned and played at random by the session)
    d = 2.6
    S["amb_wind"] = lowpass(highpass(noise(d), 400), 2800) * np.sin(np.linspace(0, np.pi, int(SR * d))) ** 1.5 * 0.7
    S["amb_rumble"] = rumble(2.4, 1.0)
    d = 2.6
    S["amb_hum"] = mix(osc(60, d) * 0.5 + osc(120.5, d) * 0.22 + osc(181, d) * 0.08, lowpass(noise(d), 220) * 0.3) * np.sin(np.linspace(0, np.pi, int(SR * d))) ** 1.2
    d = 2.8
    S["amb_far"] = jet(d, 140, 90, 0.6, 0.5) * np.sin(np.linspace(0, np.pi, int(SR * d))) ** 2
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
        mp3 = os.path.join(out, f"sfx_pulsewing_{name}.mp3")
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
