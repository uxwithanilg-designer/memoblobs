"""Blockbound sound effects: original, bright synth sounds made from oscillators, filtered noise, mallets and bell
partials — menu taps, the stage start and next-stage stings, Kubo's jump (a springy rising blip), soft and hard
landings, bounce pads, coins (a two-tone ping that climbs in a streak), stars (a sparkling arpeggio), hearts, lanterns
whooshing alight, crates cracking, checkpoint flags, falling into the void (a slide whistle down), lava sizzles, getting
hurt, respawning (a rising shimmer), blocks crumbling, spinner bars whacking you, laying bridge blocks and running out,
the bonk swing and hit, enemies poofing away, a Gloom's spooky whoo, a rival's shove, the rival beacon cracking and
shattering, your core being hit and cracking, the raiders' war horn and the wave cleared, the Golem winding up,
slamming, throwing and its boulders landing, the switches clunking and lighting, the Golem going down, race finishes,
"need more stars", the portal opening, the lava alarm, diving into the portal, the win and fail stings, the Golem
stage sting, whooshes, wind and birdsong.
The music is played live in the browser (src/bound/music.ts), so there are no music files.

usage: python scripts/gen_bound_audio.py [out=public/audio/arcade]   (needs numpy and ffmpeg)
  Files: sfx_bound_<name>.mp3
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

rng = np.random.default_rng(20261216)


def mallet(m, d=0.4, vol=1.0, bright=4.0):
    f = mtof(m)
    return (osc(f, d) * env(d, decay=d * 0.32) + osc(f * bright, d) * env(d, decay=0.02) * 0.25) * vol


def chime(m, d=0.8, vol=1.0, bright=1.0):
    f = mtof(m)
    parts = [osc(f * r, d) * env(d, decay=d * (0.35 / (1 + i * 0.7))) * (a * (bright if i else 1)) for i, (r, a) in enumerate([(1, 0.7), (2.0, 0.3), (2.76, 0.18), (5.4, 0.08)])]
    return mix(*parts) * vol


def band(x, lo, hi):
    return highpass(lowpass(x, hi), lo)


def room(x, wet=0.3):
    out = np.concatenate([x, np.zeros(int(SR * 0.5))])
    for dl, g in [(0.029, 0.45), (0.043, 0.38), (0.067, 0.3), (0.101, 0.22), (0.149, 0.15), (0.211, 0.1)]:
        i = int(SR * dl)
        out[i: i + len(x)] += lowpass(x, 3200) * g * wet
    return out


def thump(d=0.14, f0=150, f1=60, vol=1.0, click=0.25):
    return (osc(sweep(f0, f1, d), d) * env(d, a=0.002, decay=d * 0.35) + band(noise(d), 200, 2500) * env(d, a=0.001, decay=0.012) * click) * vol


def puff(d=0.2, lo=300, hi=2600, vol=0.5):
    return band(noise(d), lo, hi) * env(d, a=0.004, decay=d * 0.3) * vol


def crunch(d, lo=300, hi=2400, vol=1.0, dens=0.5):
    g = noise(d) * (rng.uniform(0, 1, int(SR * d)) > dens)
    return band(g, lo, hi) * env(d, a=0.002, decay=d * 0.35) * vol


def spring(d=0.32, f0=220, f1=880, wob=26, vol=0.8):
    t = t_(d)
    f = sweep(f0, f1, d) * (1 + 0.14 * np.sin(2 * np.pi * wob * t) * np.exp(-t * 6))
    return osc(f, d, "tri") * env(d, a=0.003, decay=d * 0.45) * vol


def slide(d, f0, f1, vol=0.6, vib=0.0):
    t = t_(d)
    f = sweep(f0, f1, d) * (1 + vib * np.sin(2 * np.pi * 6 * t))
    return lowpass(osc(f, d, "tri"), 4000) * env(d, a=0.01, release=0.08) * vol


def shimmer(d=0.8, lo=2400, hi=7000, n=16, vol=0.35):
    return mix(*[at(d, osc(rng.uniform(lo, hi), 0.12) * env(0.12, a=0.004, decay=0.04) * vol * rng.uniform(0.4, 1), rng.uniform(0, d - 0.12)) for _ in range(n)])


def arp(ms, gap=0.07, d=0.45, vol=0.7, kind="mallet"):
    tot = gap * len(ms) + d
    f = mallet if kind == "mallet" else chime
    return mix(*[at(tot, f(m, d, vol), i * gap) for i, m in enumerate(ms)])


def brass(ms, d, vol=0.5, cut=1800, swell=0.08):
    t = t_(d)
    parts = []
    for m in ms:
        f = mtof(m) * (1 + 0.004 * np.sin(2 * np.pi * 5.5 * t))
        parts.append(osc(f, d, "saw") + osc(f * 1.004, d, "saw") * 0.7)
    return lowpass(mix(*parts), cut) * env(d, a=swell, release=0.12) * vol


def fx():
    S = {}
    # ---- menus and the stage flow
    S["tap"] = mix(mallet(86, 0.14, 0.7, 3), puff(0.03, 2000, 6000, 0.25))
    S["select"] = arp([79, 86], 0.06, 0.3, 0.7)
    S["buy"] = room(mix(arp([84, 88, 91, 96], 0.05, 0.5, 0.6, "chime"), at(0.9, shimmer(0.6, 3000, 8000, 14, 0.3), 0.1)))
    S["start"] = room(mix(arp([72, 76, 79, 84], 0.08, 0.5, 0.7), at(1.0, chime(91, 0.7, 0.5), 0.34)))
    S["next"] = room(mix(whoosh(0.5, 500, 5000, 0.35), at(1.1, arp([76, 79, 83, 88], 0.07, 0.5, 0.65), 0.2), at(1.1, shimmer(0.6, 2600, 7000, 12, 0.25), 0.35)))
    # ---- moving
    S["jump"] = mix(osc(sweep(320, 760, 0.13), 0.13, "tri") * env(0.13, a=0.003, decay=0.06) * 0.7, puff(0.07, 600, 3000, 0.15))
    S["land"] = mix(thump(0.1, 160, 70, 0.8, 0.2), puff(0.09, 300, 1800, 0.25))
    S["land_hard"] = mix(thump(0.18, 140, 45, 1.0, 0.35), crunch(0.16, 200, 1600, 0.4))
    S["bounce"] = mix(spring(0.36, 200, 950, 28, 0.85), thump(0.08, 200, 90, 0.4))
    # ---- pickups
    coin = mix(osc(mtof(88), 0.07, "tri") * env(0.07, a=0.002, decay=0.05), at(0.34, osc(mtof(95), 0.27, "tri") * env(0.27, a=0.002, decay=0.09), 0.065))
    S["coin"] = mix(coin * 0.7, at(0.34, osc(mtof(107), 0.12) * env(0.12, decay=0.03) * 0.15, 0.07))
    S["star"] = room(mix(arp([84, 88, 91, 96, 100], 0.055, 0.6, 0.55, "chime"), at(1.0, shimmer(0.8, 3000, 9000, 22, 0.3), 0.05)), 0.35)
    S["heart"] = room(mix(chime(79, 0.6, 0.6), at(0.9, chime(84, 0.7, 0.6), 0.12), at(0.9, chord([67, 71, 76], 0.6, "tri", 2000, 0.25) * env(0.6, a=0.08, release=0.2), 0.05)))
    S["lantern"] = room(mix(band(noise(0.45), 300, 2200) * np.linspace(0, 1, int(SR * 0.45)) ** 2 * env(0.45, release=0.1) * 0.5, at(1.0, chime(76, 0.6, 0.55), 0.38), at(1.0, chime(83, 0.6, 0.45), 0.46)))
    S["crate"] = mix(crunch(0.28, 300, 2600, 0.9, 0.4), thump(0.14, 170, 80, 0.7, 0.4), at(0.4, mallet(60, 0.2, 0.25, 2), 0.02))
    S["check"] = room(mix(band(noise(0.3), 800, 3000) * (0.5 + 0.5 * np.sin(2 * np.pi * 24 * t_(0.3))) * env(0.3, decay=0.12) * 0.3, at(0.9, chime(84, 0.5, 0.6), 0.05), at(0.9, chime(91, 0.6, 0.6), 0.17)))
    # ---- trouble
    S["fall"] = slide(0.8, 1300, 180, 0.6, 0.02)
    sz = band(noise(0.6), 2500, 9000) * (rng.uniform(0, 1, int(SR * 0.6)) > 0.7) * env(0.6, a=0.005, decay=0.25)
    S["lava"] = mix(sz * 0.6, thump(0.3, 90, 40, 0.8, 0.2), slide(0.35, 700, 300, 0.25))
    S["hurt"] = mix(osc(sweep(620, 260, 0.2), 0.2, "saw") * env(0.2, a=0.003, decay=0.08) * 0.35, thump(0.14, 180, 70, 0.8, 0.4))
    S["respawn"] = room(mix(riser(0.5, 400, 3200, 0.25), shimmer(0.6, 2000, 7000, 14, 0.3), at(0.9, chime(84, 0.5, 0.5), 0.36)), 0.35)
    S["crumble"] = mix(crunch(0.55, 150, 1800, 0.9, 0.55), thump(0.25, 90, 40, 0.5, 0.1), at(0.6, crunch(0.3, 300, 2400, 0.5, 0.6), 0.2))
    S["spin"] = mix(thump(0.12, 220, 90, 0.8, 0.6), osc(sweep(900, 600, 0.25), 0.25, "tri") * env(0.25, decay=0.08) * 0.3, whoosh(0.22, 800, 5000, 0.35))
    S["build"] = mix(osc(mtof(64), 0.08, "tri") * env(0.08, decay=0.03) * 0.5, thump(0.09, 220, 120, 0.7, 0.6))
    S["noblocks"] = mix(blip(50, 0.09, "square", 0.25), at(0.25, blip(46, 0.12, "square", 0.25), 0.11))
    # ---- bonking and enemies
    S["bonk"] = whoosh(0.18, 700, 4000, 0.5)
    S["hit"] = mix(osc(sweep(520, 140, 0.12), 0.12) * env(0.12, a=0.001, decay=0.05), band(noise(0.05), 1000, 6000) * env(0.05, decay=0.01) * 0.5, whoosh(0.12, 900, 4000, 0.25))
    S["ko"] = mix(puff(0.35, 300, 3000, 0.7), at(0.4, osc(sweep(500, 1400, 0.16), 0.16, "tri") * env(0.16, decay=0.06) * 0.4, 0.06))
    t = t_(0.7)
    S["gloom"] = room(lowpass(osc(sweep(380, 560, 0.7) * (1 + 0.04 * np.sin(2 * np.pi * 5 * t)), 0.7, "tri"), 1800) * env(0.7, a=0.12, release=0.25) * 0.5, 0.45)
    S["shove"] = mix(thump(0.16, 130, 60, 0.9, 0.3), osc(sweep(300, 200, 0.1), 0.1, "saw") * env(0.1, decay=0.04) * 0.2)
    S["beacon"] = mix(chime(96, 0.5, 0.6, 1.4), thump(0.12, 300, 120, 0.6, 0.5), crunch(0.15, 2000, 8000, 0.3))
    S["beacon_down"] = room(mix(boom(0.9, 90, 30, 0.9), crunch(0.7, 2000, 9000, 0.6, 0.3), at(1.3, arp([100, 96, 93, 88, 84], 0.05, 0.5, 0.35, "chime"), 0.05)), 0.4)
    S["core_hit"] = mix(chime(64, 0.35, 0.5, 1.2), thump(0.1, 200, 100, 0.5, 0.4), at(0.4, blip(76, 0.08, "square", 0.15), 0.12))
    S["core_lost"] = mix(*[at(0.9, blip(m, 0.14, "square", 0.2), i * 0.16) for i, m in enumerate([76, 70, 76, 70])], at(0.9, crunch(0.4, 2000, 7000, 0.3), 0))
    S["wave"] = room(mix(brass([48, 55], 0.9, 0.6, 1500, 0.15), at(1.4, brass([50, 57], 0.6, 0.6, 1700, 0.08), 0.75)), 0.4)
    S["wave_clear"] = room(mix(brass([60, 64, 67], 0.25, 0.4, 2400, 0.02), at(1.0, brass([65, 69, 72], 0.5, 0.45, 2600, 0.03), 0.22)))
    # ---- the Golem
    S["windup"] = mix(riser(0.8, 60, 400, 0.45), lowpass(noise(0.8), 500) * np.linspace(0, 1, int(SR * 0.8)) * 0.4)
    S["slam"] = mix(boom(0.9, 70, 25, 1.0), crunch(0.5, 100, 1500, 0.7, 0.4), thump(0.2, 120, 40, 0.6, 0.6))
    S["toss"] = mix(whoosh(0.5, 200, 1800, 0.7), at(0.6, thump(0.12, 100, 60, 0.4), 0))
    S["boulder"] = mix(boom(0.55, 110, 35, 0.8), crunch(0.4, 200, 2400, 0.6, 0.45))
    S["switch"] = room(mix(thump(0.16, 240, 90, 0.9, 0.7), at(0.9, chime(84, 0.5, 0.55), 0.06), at(0.9, chime(91, 0.6, 0.55), 0.16)))
    S["switch_lit"] = mix(chime(96, 0.6, 0.5, 1.2), shimmer(0.5, 3500, 9000, 10, 0.25))
    S["boss_down"] = room(mix(boom(1.4, 80, 22, 1.0), at(2.4, crunch(1.0, 120, 1600, 0.6, 0.5), 0.15), at(2.4, arp([72, 76, 79, 84, 88], 0.09, 0.7, 0.55), 0.7), at(2.4, shimmer(0.9, 3000, 8000, 18, 0.3), 0.9)), 0.4)
    # ---- races, portals, the goal
    S["finish"] = room(mix(chime(88, 0.7, 0.6), at(1.0, chime(84, 0.7, 0.5), 0.12), at(1.0, slide(0.3, 1800, 2600, 0.25), 0.0)))
    S["rival_finish"] = chime(81, 0.4, 0.4)
    S["need"] = mix(osc(mtof(76), 0.12, "tri") * env(0.12, decay=0.06) * 0.5, at(0.4, osc(mtof(71), 0.2, "tri") * env(0.2, decay=0.08) * 0.5, 0.13))
    S["portal"] = room(mix(riser(0.7, 300, 4000, 0.3), shimmer(0.8, 2000, 7000, 18, 0.3), at(1.1, chord([72, 76, 79, 84], 0.6, "tri", 3000, 0.3) * env(0.6, a=0.02, decay=0.3), 0.45)), 0.4)
    S["lava_near"] = mix(*[at(1.0, osc(mtof(m), 0.2, "square") * env(0.2, a=0.005, release=0.04) * 0.18, i * 0.24) for i, m in enumerate([79, 74, 79, 74])])
    S["goal"] = room(mix(whoosh(0.6, 400, 6000, 0.4), at(1.2, chord([72, 79, 84, 88], 0.8, "tri", 3200, 0.35) * env(0.8, a=0.01, decay=0.4), 0.25), at(1.2, shimmer(0.9, 3000, 9000, 20, 0.3), 0.25)), 0.4)
    S["win"] = room(mix(arp([72, 76, 79, 84], 0.1, 0.4, 0.6), at(1.6, brass([72, 76, 79], 0.7, 0.35, 2800, 0.02), 0.42), at(1.6, chime(96, 0.9, 0.35), 0.45)), 0.35)
    wah = mix(*[at(1.6, slide(d, mtof(m), mtof(m) * 0.985, 0.5, 0.012), s) for (m, s, d) in [(67, 0.0, 0.28), (66, 0.3, 0.28), (65, 0.6, 0.28), (62, 0.9, 0.65)]])
    S["fail"] = room(wah, 0.3)
    S["boss"] = room(mix(braam(36, 1.6, 0.8), at(2.0, thump(0.3, 90, 40, 1.0, 0.4), 0.0), at(2.0, thump(0.3, 90, 40, 1.0, 0.4), 0.5), at(2.0, brass([48, 51, 55], 1.0, 0.45, 1400, 0.1), 0.9)), 0.45)
    # ---- air
    S["whoosh"] = whoosh(0.45, 400, 4500, 0.6)
    w = band(noise(1.8), 200, 1200) * (0.5 + 0.5 * np.sin(np.pi * np.linspace(0, 1, int(SR * 1.8)))) * 0.5
    S["wind"] = w
    S["chirp"] = mix(*[at(0.6, osc(sweep(2600 + i * 200, 4200, 0.07), 0.07) * env(0.07, a=0.005, decay=0.03) * 0.5, i * 0.11) for i in range(3)])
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
        mp3 = os.path.join(out, f"sfx_bound_{name}.mp3")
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
