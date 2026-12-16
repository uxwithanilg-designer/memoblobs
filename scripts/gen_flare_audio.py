"""Flarepoint Heroes sound effects: original synth sounds made from oscillators, filtered noise, thumps, mallets and
bell partials — menu taps and stage stings; eight guns (each a sharp crack, a body and a room tail of its own: the
Ranger rifle, the Striker burst rifle, the Hornet SMG, the Thunder shotgun with its pump, the Longshot sniper with its
long echo and bolt, the Brute machine gun, the Hand Cannon and the golden Sunspark); reloads, dry clicks and gun swaps;
the hit tick, the headshot ding, getting hurt, the takedown sting, a takedown far away, being taken down, dropping back
in, double takedowns and streaks, bullets whizzing past; footsteps, jumps, landings and jump pads; the four heroes'
powers (the Boom Jar's blast, the Shock Orb's zap, the Star Blade's ring, the Hatchet's thunk, the Hammer Slam, the
Dash Cut, the Grapple's hook and zip, the Blink); cards (ready and turned over); the Flare Point's tick, taking it and
losing it; relics picked up and banked; the cart rolling and its checkpoints; the Gun Ladder's next rung; taking and
losing the lead; the Warden's alarms, laser, stomp, rockets, core hits, its phase change, its fall and its entrance;
overtime, the win and the loss; whooshes, wind, birdsong and the go beep.
The music is played live in the browser (src/flare/music.ts), so there are no music files.

usage: python scripts/gen_flare_audio.py [out=public/audio/arcade]   (needs numpy and ffmpeg)
  Files: sfx_flare_<name>.mp3
"""
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_honk_audio import SR, at, env, highpass, lowpass, mix, noise, osc, sweep, t_  # noqa: E402
from gen_codefall_audio import blip, boom, braam, chord, mtof, riser, whoosh, zap  # noqa: E402
from gen_bound_audio import arp, band, brass, chime, crunch, mallet, puff, room, shimmer, slide, spring, thump  # noqa: E402

rng = np.random.default_rng(20261217)


def tail(x, wet=0.35, length=0.6, cut=2600):
    """a bigger room: a run of early reflections and a soft decaying wash"""
    out = np.concatenate([x, np.zeros(int(SR * length))])
    lp = lowpass(x, cut)
    for dl, g in [(0.031, 0.5), (0.047, 0.42), (0.071, 0.34), (0.109, 0.27), (0.163, 0.2), (0.241, 0.14), (0.353, 0.09), (0.47, 0.05)]:
        i = int(SR * dl)
        n = min(len(lp), len(out) - i)
        if n > 0:
            out[i: i + n] += lp[:n] * g * wet
    return out


def shot(d=0.3, crack=(1800, 9000), body=(300, 2200), low=(170, 48), vol=1.0, cdec=0.01, bdec=0.06, ldec=0.05, lvol=0.9, wet=0.3, tl=0.4):
    """a gunshot: a bright crack, a noisy body, a low punch and a room tail"""
    c = band(noise(d), *crack) * env(d, a=0.0005, decay=cdec) * 1.2
    b = band(noise(d), *body) * env(d, a=0.001, decay=bdec) * 0.9
    p = osc(sweep(low[0], low[1], d), d) * env(d, a=0.001, decay=ldec) * lvol
    return tail(mix(c, b, p) * vol, wet, tl)


def click(d=0.03, lo=2000, hi=9000, vol=0.6, f=None):
    x = band(noise(d), lo, hi) * env(d, a=0.0005, decay=0.004) * vol
    if f:
        x = mix(x, osc(f, d) * env(d, a=0.0005, decay=0.006) * vol * 0.5)
    return x


def clack(d=0.08, f=900, vol=0.7):
    return mix(click(0.03, 1500, 7000, vol), at(d, osc(f, d, "square") * env(d, a=0.001, decay=0.012) * vol * 0.25, 0.002), at(d, thump(0.05, 260, 140, vol * 0.4, 0.2), 0.0))


def zipline(d=0.35, f0=900, f1=300, vol=0.5):
    t = t_(d)
    return band(noise(d), 600, 5000) * (0.5 + 0.5 * np.sin(2 * np.pi * sweep(80, 30, d) * t)) * env(d, a=0.01, release=0.08) * vol + osc(sweep(f0, f1, d), d, "tri") * env(d, decay=d * 0.4) * vol * 0.2


def fx():
    S = {}
    # ---- menus and the stage flow
    S["tap"] = mix(mallet(86, 0.12, 0.6, 3), click(0.02, 3000, 9000, 0.3))
    S["select"] = mix(arp([79, 86], 0.05, 0.25, 0.6), at(0.4, click(0.03, 2000, 8000, 0.35), 0.0))
    S["buy"] = room(mix(arp([84, 88, 91, 96], 0.05, 0.5, 0.6, "chime"), at(0.9, shimmer(0.6, 3000, 8000, 14, 0.3), 0.1)))
    S["start"] = tail(mix(brass([60, 67], 0.35, 0.5, 2200, 0.01), at(1.0, brass([62, 69, 74], 0.6, 0.5, 2600, 0.02), 0.32), at(1.0, thump(0.25, 110, 40, 0.9, 0.3), 0.32)), 0.35, 0.6)
    S["next"] = tail(mix(whoosh(0.45, 500, 6000, 0.35), at(1.3, brass([62, 69], 0.3, 0.45, 2400, 0.01), 0.22), at(1.3, brass([67, 74, 79], 0.6, 0.5, 2800, 0.02), 0.5), at(1.3, thump(0.3, 110, 40, 0.9, 0.3), 0.5), at(1.3, shimmer(0.6, 2600, 7000, 12, 0.22), 0.55)), 0.35, 0.6)
    S["count"] = mix(*[at(1.1, osc(mtof(m), 0.12, "square") * env(0.12, a=0.002, release=0.03) * 0.25, i * 0.26) for i, m in enumerate([72, 72, 72])], at(1.1, osc(mtof(84), 0.32, "square") * env(0.32, a=0.002, release=0.08) * 0.3, 0.78))
    # ---- guns
    S["shot_ranger"] = shot(0.26, (1800, 9000), (300, 2400), (170, 55), 1.0, 0.009, 0.05, 0.045, 0.85, 0.32, 0.35)
    S["shot_striker"] = shot(0.22, (2200, 10000), (400, 2800), (200, 70), 0.95, 0.008, 0.04, 0.035, 0.7, 0.3, 0.3)
    S["shot_hornet"] = shot(0.16, (2600, 10000), (600, 3200), (240, 90), 0.8, 0.006, 0.028, 0.025, 0.55, 0.22, 0.22)
    pump = mix(clack(0.08, 700, 0.6), at(0.2, clack(0.08, 1000, 0.6), 0.12))
    S["shot_thunder"] = mix(shot(0.5, (1200, 8000), (150, 1800), (120, 35), 1.0, 0.016, 0.12, 0.1, 1.1, 0.4, 0.55), at(1.2, pump * 0.5, 0.42))
    S["shot_longshot"] = mix(shot(0.5, (1500, 11000), (200, 2200), (140, 34), 1.0, 0.012, 0.09, 0.09, 1.1, 0.55, 0.95), at(1.6, mix(clack(0.08, 800, 0.4), at(0.2, clack(0.08, 1200, 0.45), 0.13)), 0.6))
    S["shot_brute"] = shot(0.26, (1400, 8000), (200, 2000), (140, 45), 1.0, 0.01, 0.06, 0.06, 1.0, 0.32, 0.35)
    S["shot_cannon"] = shot(0.32, (1600, 9000), (200, 2400), (160, 40), 1.0, 0.012, 0.07, 0.07, 1.1, 0.38, 0.45)
    S["shot_sunspark"] = mix(shot(0.36, (2000, 11000), (400, 3000), (180, 50), 1.0, 0.01, 0.06, 0.06, 0.9, 0.4, 0.5), at(1.0, chime(91, 0.7, 0.6, 1.3), 0.02), at(1.0, shimmer(0.7, 3000, 9000, 16, 0.3), 0.04))
    S["reload"] = mix(clack(0.07, 600, 0.55), at(0.62, puff(0.08, 800, 4000, 0.25), 0.12), at(0.62, clack(0.08, 900, 0.7), 0.3), at(0.62, click(0.03, 3000, 9000, 0.4, 2200), 0.44))
    S["empty"] = mix(click(0.03, 2500, 9000, 0.6, 1800), at(0.15, click(0.03, 2000, 7000, 0.35), 0.07))
    S["swap"] = mix(whoosh(0.16, 600, 3500, 0.35), at(0.25, clack(0.07, 800, 0.5), 0.12))
    # ---- hits and takedowns
    S["hit"] = mix(click(0.025, 3000, 10000, 0.8, 2600), at(0.06, osc(3200, 0.04) * env(0.04, a=0.0005, decay=0.01) * 0.3, 0.004))
    S["head"] = mix(chime(98, 0.4, 0.75, 1.5), click(0.025, 3000, 10000, 0.6, 2800))
    S["hurt"] = mix(thump(0.18, 130, 55, 1.0, 0.5), band(noise(0.15), 200, 1400) * env(0.15, a=0.002, decay=0.05) * 0.5, osc(sweep(300, 160, 0.14), 0.14, "saw") * env(0.14, decay=0.05) * 0.12)
    S["ko"] = tail(mix(thump(0.14, 200, 70, 0.8, 0.6), crunch(0.18, 1500, 8000, 0.5, 0.3), at(0.6, chime(88, 0.45, 0.55, 1.3), 0.04), at(0.6, chime(95, 0.5, 0.5, 1.2), 0.1)), 0.25, 0.4)
    S["ko_far"] = mix(puff(0.3, 400, 3500, 0.6), at(0.5, shimmer(0.4, 2500, 7000, 8, 0.25), 0.04))
    S["down"] = tail(mix(whoosh(0.5, 200, 2500, 0.5), thump(0.4, 90, 30, 1.0, 0.2), at(1.0, slide(0.6, 520, 180, 0.35), 0.1)), 0.35, 0.7, 1500)
    S["spawn"] = room(mix(riser(0.45, 300, 3000, 0.3), at(0.8, shimmer(0.5, 2200, 7000, 12, 0.3), 0.1), at(0.8, thump(0.16, 160, 70, 0.6, 0.3), 0.42)), 0.35)
    S["multi"] = tail(mix(brass([67, 71, 74], 0.35, 0.55, 3000, 0.005), at(0.6, brass([69, 73, 76], 0.4, 0.5, 3200, 0.005), 0.16), thump(0.2, 120, 45, 0.8, 0.3)), 0.3, 0.5)
    S["streak"] = tail(mix(riser(0.45, 400, 5000, 0.35), at(1.0, brass([62, 69, 74, 78], 0.6, 0.55, 3000, 0.01), 0.4), at(1.0, thump(0.3, 110, 35, 1.0, 0.3), 0.4)), 0.35, 0.6)
    t = t_(0.18)
    S["whiz"] = band(noise(0.18), 1500, 7000) * np.exp(-((t - 0.07) ** 2) / 0.0012) * 0.9 + osc(sweep(1800, 900, 0.18), 0.18) * np.exp(-((t - 0.07) ** 2) / 0.0012) * 0.15
    # ---- moving
    S["step"] = mix(band(noise(0.07), 250, 2200) * env(0.07, a=0.002, decay=0.018) * 0.7, thump(0.06, 130, 70, 0.4, 0.1))
    S["jump"] = mix(puff(0.12, 500, 3000, 0.35), osc(sweep(260, 420, 0.1), 0.1, "tri") * env(0.1, a=0.003, decay=0.04) * 0.25)
    S["land"] = mix(thump(0.12, 150, 55, 0.9, 0.3), band(noise(0.1), 200, 1800) * env(0.1, a=0.001, decay=0.025) * 0.5)
    S["pad"] = mix(spring(0.4, 180, 1000, 24, 0.7), whoosh(0.45, 400, 5000, 0.4), thump(0.1, 200, 80, 0.6, 0.4))
    # ---- powers
    S["throw"] = mix(whoosh(0.28, 500, 4500, 0.6), at(0.3, click(0.03, 1500, 6000, 0.3), 0.0))
    S["jar"] = tail(mix(boom(0.8, 95, 28, 1.0), crunch(0.6, 200, 3000, 0.8, 0.35), band(noise(0.08), 1500, 9000) * env(0.08, a=0.0005, decay=0.012) * 1.0, at(0.9, crunch(0.4, 1500, 7000, 0.35, 0.6), 0.15)), 0.35, 0.7, 1800)
    S["orb"] = tail(mix(zap(2400, 300, 0.35, 0.6), band(noise(0.5), 2000, 9000) * (rng.uniform(0, 1, int(SR * 0.5)) > 0.82) * env(0.5, a=0.002, decay=0.15) * 0.8, thump(0.16, 200, 80, 0.6, 0.3)), 0.3, 0.5)
    S["star"] = mix(chime(100, 0.35, 0.5, 1.6), whoosh(0.18, 1500, 8000, 0.4), click(0.03, 3000, 10000, 0.4))
    S["hatchet"] = mix(thump(0.12, 260, 110, 0.9, 0.6), crunch(0.12, 400, 3000, 0.6, 0.4), at(0.3, mallet(55, 0.18, 0.25, 2), 0.01))
    S["slam"] = tail(mix(boom(0.9, 80, 24, 1.0), crunch(0.5, 100, 1800, 0.8, 0.4), thump(0.22, 130, 40, 0.8, 0.6)), 0.35, 0.6, 1400)
    S["dash"] = mix(whoosh(0.32, 700, 8000, 0.8), at(0.35, chime(96, 0.25, 0.35, 1.6), 0.08), at(0.35, click(0.03, 3000, 10000, 0.4), 0.1))
    S["grapple"] = mix(click(0.04, 1500, 8000, 0.7, 1400), at(0.5, zipline(0.42, 1100, 500, 0.55), 0.04))
    S["blink"] = room(mix(osc(sweep(400, 2400, 0.22), 0.22) * env(0.22, a=0.005, decay=0.1) * 0.5, at(0.6, shimmer(0.45, 2500, 8000, 12, 0.3), 0.04), whoosh(0.2, 1200, 7000, 0.3)), 0.3)
    # ---- cards
    S["card"] = room(mix(arp([79, 84, 88], 0.06, 0.45, 0.55, "chime"), at(0.7, shimmer(0.5, 3000, 9000, 10, 0.25), 0.1)))
    S["flip"] = room(mix(whoosh(0.15, 1000, 6000, 0.35), at(0.9, click(0.03, 2000, 8000, 0.4), 0.1), at(0.9, arp([84, 88, 91, 96], 0.045, 0.5, 0.5, "chime"), 0.14), at(0.9, shimmer(0.6, 3000, 9000, 14, 0.25), 0.2)))
    # ---- objectives
    S["zone_tick"] = mallet(84, 0.1, 0.5, 2.5)
    S["zone_take"] = tail(mix(brass([62, 69], 0.3, 0.5, 2400, 0.01), at(0.9, brass([67, 74], 0.55, 0.5, 2600, 0.01), 0.2), at(0.9, shimmer(0.5, 2600, 7000, 10, 0.2), 0.25)), 0.3, 0.5)
    S["zone_lost"] = tail(mix(brass([67, 70], 0.3, 0.5, 1800, 0.01), at(0.9, brass([62, 65], 0.55, 0.5, 1600, 0.01), 0.22)), 0.3, 0.5)
    S["relic"] = room(mix(chime(91, 0.45, 0.55, 1.3), at(0.6, chime(96, 0.5, 0.45, 1.3), 0.07), shimmer(0.4, 3000, 9000, 8, 0.25)), 0.3)
    S["bank"] = room(mix(arp([79, 84, 88, 91, 96], 0.05, 0.55, 0.55, "chime"), at(1.0, brass([67, 72, 76], 0.5, 0.35, 2800, 0.01), 0.18), at(1.0, shimmer(0.7, 3000, 9000, 18, 0.3), 0.1)), 0.35)
    rum = lowpass(noise(0.9), 300) * (0.6 + 0.4 * np.sin(2 * np.pi * 9 * t_(0.9))) * env(0.9, a=0.08, release=0.25) * 0.8
    S["cart"] = mix(clack(0.1, 500, 0.7), at(1.0, rum, 0.08), at(1.0, osc(sweep(60, 90, 0.9), 0.9, "saw") * env(0.9, a=0.1, release=0.3) * 0.12, 0.08))
    S["checkpoint"] = tail(mix(brass([60, 64, 67], 0.22, 0.45, 2600, 0.005), at(1.2, brass([65, 69, 72], 0.22, 0.45, 2800, 0.005), 0.2), at(1.2, brass([67, 72, 76, 79], 0.7, 0.5, 3200, 0.01), 0.42), at(1.2, thump(0.3, 110, 40, 0.9, 0.3), 0.42)), 0.35, 0.6)
    S["rung"] = mix(arp([72, 79, 84], 0.045, 0.3, 0.5), at(0.5, clack(0.08, 900, 0.5), 0.0))
    S["lead"] = tail(mix(brass([64, 71], 0.25, 0.45, 2600, 0.01), at(0.8, brass([67, 74, 79], 0.5, 0.45, 2800, 0.01), 0.18)), 0.3, 0.4)
    S["behind"] = tail(mix(brass([64, 67], 0.25, 0.45, 1800, 0.01), at(0.8, brass([60, 63], 0.5, 0.45, 1600, 0.01), 0.2)), 0.3, 0.4)
    # ---- the Warden
    S["warn"] = mix(*[at(0.8, osc(mtof(m), 0.16, "square") * env(0.16, a=0.004, release=0.04) * 0.25, i * 0.2) for i, m in enumerate([81, 76, 81])])
    hum = osc(sweep(80, 140, 1.1), 1.1, "saw") * 0.3 + osc(sweep(160, 280, 1.1), 1.1, "square") * 0.08
    S["laser"] = mix(riser(0.6, 400, 3000, 0.4), at(1.7, lowpass(hum, 1800) * env(1.1, a=0.02, release=0.3), 0.55), at(1.7, zap(3000, 800, 0.2, 0.4), 0.55))
    S["stomp"] = tail(mix(boom(1.1, 70, 20, 1.0), crunch(0.7, 80, 1400, 0.8, 0.45), thump(0.3, 110, 30, 0.8, 0.5)), 0.35, 0.8, 1200)
    S["rocket"] = mix(slide(0.45, 2200, 500, 0.3, 0.0), at(1.3, tail(mix(boom(0.7, 100, 28, 1.0), crunch(0.5, 200, 3000, 0.7, 0.35), band(noise(0.06), 1500, 9000) * env(0.06, a=0.0005, decay=0.01)), 0.3, 0.5, 1800), 0.42))
    S["boss_hit"] = mix(chime(76, 0.3, 0.45, 1.6), click(0.03, 2000, 9000, 0.5, 1600), thump(0.08, 300, 160, 0.4, 0.4))
    S["boss_phase"] = tail(mix(braam(38, 1.4, 0.9), at(1.8, riser(0.6, 200, 2500, 0.3), 0.6), at(1.8, thump(0.3, 90, 30, 1.0, 0.4), 1.2)), 0.4, 0.8, 1400)
    S["boss_down"] = tail(mix(boom(1.4, 80, 20, 1.0), at(2.6, crunch(1.0, 120, 1600, 0.7, 0.5), 0.12), at(2.6, boom(0.9, 110, 30, 0.8), 0.45), at(2.6, brass([60, 64, 67, 72], 1.1, 0.5, 3000, 0.02), 0.9), at(2.6, shimmer(1.0, 3000, 9000, 22, 0.3), 1.0)), 0.4, 0.8, 2000)
    S["boss"] = tail(mix(braam(36, 1.6, 0.9), at(2.2, thump(0.3, 90, 30, 1.0, 0.4), 0.05), at(2.2, thump(0.3, 90, 30, 1.0, 0.4), 0.55), at(2.2, thump(0.3, 90, 30, 1.0, 0.4), 1.05), at(2.2, brass([48, 51, 55], 1.0, 0.45, 1400, 0.1), 1.1)), 0.4, 0.8, 1400)
    # ---- the end of a match
    S["overtime"] = mix(*[at(1.0, osc(mtof(m), 0.14, "square") * env(0.14, a=0.003, release=0.03) * 0.25, i * 0.16) for i, m in enumerate([84, 84, 84])], at(1.0, brass([60, 66], 0.45, 0.5, 2200, 0.01), 0.5))
    S["win"] = tail(mix(brass([60, 67], 0.18, 0.5, 2600, 0.005), at(2.0, brass([62, 69], 0.18, 0.5, 2800, 0.005), 0.2), at(2.0, brass([64, 71, 76], 0.18, 0.5, 3000, 0.005), 0.4), at(2.0, brass([67, 72, 76, 84], 1.0, 0.55, 3400, 0.01), 0.62), at(2.0, thump(0.35, 110, 35, 1.0, 0.3), 0.62), at(2.0, shimmer(1.0, 3000, 9000, 22, 0.3), 0.7)), 0.35, 0.8)
    S["fail"] = tail(mix(brass([64, 67], 0.3, 0.45, 1800, 0.02), at(1.8, brass([62, 65], 0.3, 0.45, 1600, 0.02), 0.34), at(1.8, brass([57, 60, 64], 1.0, 0.45, 1300, 0.04), 0.7), at(1.8, thump(0.4, 90, 30, 0.8, 0.2), 0.7)), 0.35, 0.8, 1600)
    # ---- air
    S["whoosh"] = whoosh(0.45, 400, 4500, 0.6)
    S["wind"] = band(noise(1.8), 200, 1200) * (0.5 + 0.5 * np.sin(np.pi * np.linspace(0, 1, int(SR * 1.8)))) * 0.5
    S["birds"] = mix(*[at(0.9, osc(sweep(2400 + i * 260, 4000 + i * 120, 0.07), 0.07) * env(0.07, a=0.005, decay=0.03) * 0.5, i * 0.12 + (0.18 if i > 2 else 0)) for i in range(5)])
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
        mp3 = os.path.join(out, f"sfx_flare_{name}.mp3")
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
