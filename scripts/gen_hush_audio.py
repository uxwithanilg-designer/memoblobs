"""Hushwater sound effects: original synth sounds made from oscillators, filtered noise, bell partials and bubble
blips — the menu taps and stings, footsteps on wet tile (and wading), jumps, landings, the diving board's spring,
splashes small and huge, swimming strokes, climbing out with the water pouring off you, drips plinking into still
water, pearls (a glassy ring), boosts (a flare hissing alight, a glowstick snapping, the leap's rising sweep),
checkpoints, valves squealing round and clunking home, the slide's gate grinding up, tiles sinking with a burble,
glass tiles cracking and shattering, the Murk (a gurgling growl, a wet breath as it peeks, the low hum when it hears
you, the shriek as it hunts, rising bubbles before it lunges, the lunge itself), being caught (strings, a splash, a
muffled boom underwater), coming up gasping, the heartbeat, the lights dying and flickering, the Deep's rumble and
slam, a sonar echo, the Murk's dash and grab, a runner caught or escaping, a tile tipped over, the slide's whoosh,
and the win, fail and boss stings.
The music is played live in the browser (src/hush/music.ts), so there are no music files.

usage: python scripts/gen_hush_audio.py [out=public/audio/arcade]   (needs numpy and ffmpeg)
  Files: sfx_hush_<name>.mp3
"""
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_honk_audio import SR, at, bubbles, env, highpass, lowpass, mix, noise, osc, sweep, t_  # noqa: E402
from gen_codefall_audio import blip, boom, braam, chord, mtof, riser, whoosh  # noqa: E402
from gen_hum_audio import band, breath, chime, clack, creak, growl, metal, reverb, shimmer, shriek, strings_hit, thump  # noqa: E402

rng = np.random.default_rng(20261217 + 7)


def wet(d, lo=300, hi=4000, vol=1.0, decay=0.12):
    """water hitting something: a noise burst with a quick body"""
    return band(noise(d), lo, hi) * env(d, a=0.004, decay=decay) * vol


def gurgle(d, vol=0.5, lo=200, hi=900, n=None):
    """bubbles low and close together: a throat under water"""
    n = n or int(d / 0.035)
    return mix(*[at(d, osc(sweep(float(rng.uniform(lo, hi)), float(rng.uniform(hi, hi * 1.8)), 0.04), 0.04) * env(0.04, decay=0.015) * float(rng.uniform(0.4, 1)), i * d / n + float(rng.uniform(0, 0.01))) for i in range(n)]) * vol


def under(x, cut=500):
    """heard from under the water: dark and smeared"""
    return reverb(lowpass(x, cut), 0.7, 0.5)


def splash(size=1.0, vol=1.0):
    d = 0.5 + 0.5 * size
    return mix(
        thump(0.2, 90 - 20 * size, 0.6 * size, 0.2),
        wet(d, 250, 6000, 0.9, 0.08 + 0.1 * size),
        at(d + 0.3, wet(d * 0.8, 600, 3500, 0.35, 0.2 * size), 0.06),
        at(d + 0.4, bubbles(int(6 + 8 * size), 0.6, 400, 1400, 0.035, 0.25), 0.12),
        at(d + 0.5, lowpass(noise(0.5), 1200) * env(0.5, a=0.1, decay=0.2) * 0.25 * size, 0.2),
    ) * vol


def step_tile(vol=1.0):
    return mix(thump(0.1, 170, 0.45, 0.6), band(noise(0.06), 2500, 8000) * env(0.06, decay=0.01) * 0.35) * vol


def fx():
    S = {}
    # menus and flow
    S["tap"] = mix(clack(0.5, 2000), at(0.2, chime(91, 0.2, 0.15), 0.01))
    S["select"] = reverb(mix(chime(74, 0.6, 0.5), at(0.9, chime(81, 0.6, 0.45), 0.09), at(0.9, bubbles(4, 0.3, 700, 1600, 0.04, 0.15), 0.0)), 0.6, 0.45)
    S["buy"] = reverb(mix(shimmer(0.6, 3000, 8000, 10, 0.3), chime(84, 0.9, 0.5), at(1.2, chime(91, 0.9, 0.45), 0.12), at(1.2, chime(96, 0.8, 0.3), 0.24)), 0.7, 0.45)
    d = 3.0
    S["start"] = reverb(mix(riser(1.4, 150, 2500, 0.2), at(d, splash(0.6, 0.5), 1.25), at(d, braam(33, 1.6, 0.5), 1.3), at(d, chime(57, 1.6, 0.5), 1.35), at(d, chime(64, 1.4, 0.3), 1.5)), 0.9, 0.5)
    d = 2.8
    S["next"] = reverb(mix(whoosh(0.9, 200, 2500, 0.3), at(d, splash(0.8, 0.6), 0.6), at(d, braam(36, 1.4, 0.4), 0.85), at(d, chime(69, 1.4, 0.45), 0.9), at(d, chime(76, 1.2, 0.3), 1.05)), 0.9, 0.5)
    # moving
    S["step"] = step_tile(0.9)
    S["step_wet"] = mix(step_tile(0.7), wet(0.18, 500, 3000, 0.35, 0.03), at(0.25, bubbles(2, 0.1, 600, 1200, 0.03, 0.12), 0.02))
    S["jump"] = mix(breath(0.18, False, 0.35, 600, 3000), band(noise(0.1), 1500, 5000) * env(0.1, decay=0.03) * 0.25)
    S["land"] = mix(thump(0.18, 120, 0.8, 0.5), band(noise(0.1), 1500, 6000) * env(0.1, decay=0.02) * 0.3)
    S["land_wet"] = mix(thump(0.18, 110, 0.7, 0.4), wet(0.35, 400, 4000, 0.6, 0.05), at(0.4, bubbles(3, 0.15, 500, 1100, 0.03, 0.15), 0.04))
    S["board"] = reverb(mix(osc(sweep(120, 70, 0.4) * (1 + 0.15 * np.sin(2 * np.pi * 22 * t_(0.4))), 0.4, "tri") * env(0.4, decay=0.15) * 0.8, thump(0.15, 140, 0.6, 0.6), at(0.7, whoosh(0.4, 600, 3000, 0.4), 0.08)), 0.4, 0.3)
    S["splash"] = reverb(splash(0.7), 0.7, 0.45)
    S["splash_big"] = reverb(mix(splash(1.3), boom(0.7, 70, 30, 0.5)), 0.9, 0.5)
    S["swim"] = mix(lowpass(noise(0.45), 1400) * np.sin(np.linspace(0, np.pi, int(SR * 0.45))) ** 1.5 * 0.6, at(0.55, bubbles(4, 0.2, 400, 900, 0.04, 0.15), 0.15))
    S["climb"] = mix(thump(0.2, 100, 0.6, 0.3), at(1.0, lowpass(noise(0.9), 2500) * env(0.9, a=0.02, decay=0.35) * 0.5, 0.05), at(1.0, bubbles(6, 0.5, 600, 1500, 0.05, 0.12), 0.2), at(1.0, breath(0.35, True, 0.4, 500, 2600), 0.15))
    S["drip"] = reverb(mix(osc(sweep(900, 2600, 0.05), 0.05) * env(0.05, a=0.002, decay=0.018) * 0.6, at(0.2, osc(sweep(1500, 2100, 0.08), 0.08) * env(0.08, decay=0.03) * 0.25, 0.03)), 1.0, 0.65)
    S["wake"] = reverb(mix(lowpass(noise(0.9), 900) * np.sin(np.linspace(0, np.pi, int(SR * 0.9))) ** 2 * 0.6, at(1.0, gurgle(0.4, 0.2), 0.3)), 0.9, 0.5)
    # pickups and the course
    S["pearl"] = reverb(mix(chime(91, 0.5, 0.5, 1.4), at(0.6, chime(98, 0.4, 0.25, 1.6), 0.05), band(noise(0.03), 4000, 9000) * env(0.03, decay=0.008) * 0.2), 0.6, 0.45)
    S["boost"] = reverb(mix(shimmer(0.7, 2500, 8000, 14, 0.35), chime(79, 0.8, 0.45), at(1.0, chime(86, 0.7, 0.4), 0.1), at(1.0, chime(91, 0.6, 0.3), 0.2)), 0.7, 0.45)
    t = t_(1.6)
    S["flare"] = reverb(mix(clack(0.6, 1500), at(1.8, band(noise(1.6), 1800, 8000) * (0.6 + 0.4 * np.sin(2 * np.pi * 13 * t)) * env(1.6, a=0.05, decay=None, release=0.6) * 0.55, 0.05), at(1.8, lowpass(noise(1.5), 400) * env(1.5, a=0.2, release=0.5) * 0.4, 0.1)), 0.6, 0.35)
    S["glow"] = reverb(mix(clack(0.9, 2600), at(0.3, clack(0.6, 1900), 0.02), at(1.2, shimmer(1.0, 2000, 6000, 16, 0.35), 0.06), at(1.2, osc(sweep(300, 900, 0.8), 0.8, "tri") * env(0.8, a=0.2, decay=None, release=0.3) * 0.2, 0.05)), 0.7, 0.45)
    S["leap"] = reverb(mix(osc(sweep(250, 1400, 0.5), 0.5, "tri") * env(0.5, a=0.02, decay=0.25) * 0.5, whoosh(0.5, 800, 5000, 0.35), at(0.9, chime(84, 0.5, 0.35), 0.25)), 0.5, 0.35)
    S["check"] = reverb(mix(clack(0.5, 1300), at(1.4, chime(76, 1.0, 0.45), 0.05), at(1.4, chime(81, 1.0, 0.4), 0.15), at(1.4, chime(88, 0.9, 0.3), 0.27)), 0.8, 0.5)
    S["valve_turn"] = reverb(mix(creak(0.45, 520, 600, 0.45, 0.8), at(0.6, metal(0.3, 420, 0.25), 0.1)), 0.6, 0.4)
    S["valve"] = reverb(mix(creak(0.4, 600, 700, 0.4, 0.8), at(1.4, thump(0.25, 70, 1.0, 0.6), 0.35), at(1.4, metal(0.6, 330, 0.5), 0.36), at(1.4, chime(72, 0.9, 0.4), 0.45), at(1.4, lowpass(noise(0.8), 600) * env(0.8, a=0.2, decay=0.3) * 0.35, 0.4)), 0.8, 0.45)
    S["gate"] = reverb(mix(creak(1.2, 140, 110, 0.6, 0.9), at(1.8, metal(0.6, 260, 0.5), 1.1), at(1.8, thump(0.3, 60, 0.9, 0.5), 1.15), at(1.8, chime(69, 1.0, 0.4), 1.25)), 0.9, 0.5)
    S["sink"] = reverb(mix(creak(0.6, 110, 80, 0.3, 0.9), at(1.2, gurgle(0.8, 0.35, 250, 700), 0.2), at(1.2, lowpass(noise(0.9), 500) * env(0.9, a=0.2, decay=0.4) * 0.35, 0.15)), 0.8, 0.45)
    S["crack"] = reverb(mix(*[at(0.45, mix(band(noise(0.025), 3000, 9000) * env(0.025, decay=0.006) * float(rng.uniform(0.5, 1)), osc(float(rng.uniform(2500, 4500)), 0.03) * env(0.03, decay=0.008) * 0.25), i * 0.06 + float(rng.uniform(0, 0.02))) for i in range(5)]), 0.6, 0.4)
    S["break"] = reverb(mix(*[at(1.0, osc(float(rng.uniform(2200, 6000)), 0.25) * env(0.25, decay=float(rng.uniform(0.03, 0.1))) * float(rng.uniform(0.2, 0.5)), float(rng.uniform(0, 0.25))) for _ in range(22)], band(noise(0.4), 2500, 10000) * env(0.4, decay=0.08) * 0.6, at(1.0, splash(0.6, 0.6), 0.15)), 0.8, 0.45)
    S["rise"] = mix(bubbles(5, 0.35, 500, 1300, 0.05, 0.25), at(0.6, lowpass(noise(0.4), 900) * env(0.4, a=0.1, decay=0.2) * 0.2, 0.05))
    # the Murk
    S["growl"] = reverb(mix(lowpass(growl(1.3, 44, 1.0), 700), at(1.4, gurgle(1.1, 0.35, 150, 600), 0.1)), 1.0, 0.55)
    S["peek"] = reverb(mix(breath(0.8, True, 0.55, 250, 1400), at(1.2, gurgle(0.5, 0.3, 200, 600), 0.3), at(1.2, wet(0.3, 300, 2000, 0.25, 0.1), 0.0)), 1.0, 0.6)
    S["hear"] = reverb(mix(osc(sweep(70, 62, 1.0), 1.0, "saw") * env(1.0, a=0.15, decay=0.5) * 0.25, lowpass(growl(0.9, 50, 0.6), 600), at(1.2, clack(0.25, 900), 0.6)), 1.0, 0.55)
    S["hunt"] = reverb(mix(splash(0.7, 0.6), at(1.4, lowpass(shriek(1.0, 700, 1100, 0.8), 2600), 0.08), at(1.4, gurgle(0.6, 0.3), 0.3)), 1.0, 0.55)
    S["warn"] = reverb(mix(bubbles(12, 0.7, 300, 900, 0.05, 0.45), at(1.0, lowpass(growl(0.7, 55, 0.7), 900), 0.2), at(1.0, osc(sweep(60, 120, 0.8), 0.8, "saw") * env(0.8, a=0.4, decay=None, release=0.1) * 0.2, 0.1)), 0.8, 0.45)
    S["lunge"] = reverb(mix(splash(1.2, 0.9), at(1.4, shriek(0.8, 900, 1500, 0.7), 0.04), at(1.4, boom(0.6, 80, 30, 0.5), 0.0)), 1.0, 0.55)
    d = 2.6
    S["caught"] = reverb(mix(strings_hit(1.4, 0.9, 89), splash(1.3, 0.8), at(d, under(mix(boom(1.4, 60, 22, 1.0), gurgle(1.2, 0.6, 150, 500)), 450), 0.35)), 1.0, 0.5)
    S["respawn"] = reverb(mix(breath(0.55, True, 0.8, 500, 3000), at(1.2, lowpass(noise(0.8), 2000) * env(0.8, a=0.02, decay=0.3) * 0.35, 0.05), at(1.2, chime(69, 0.9, 0.3), 0.35)), 0.6, 0.4)
    S["flee"] = reverb(mix(lowpass(shriek(0.7, 900, 600, 0.5), 1800), at(1.4, gurgle(1.0, 0.4, 200, 700), 0.2), at(1.4, lowpass(noise(1.0), 800) * env(1.0, a=0.05, decay=0.4) * 0.3, 0.2)), 1.0, 0.55)
    S["heartbeat"] = mix(lowpass(thump(0.16, 55, 1.0, 0.0), 200), at(0.5, lowpass(thump(0.14, 50, 0.75, 0.0), 200), 0.17))
    S["last_breath"] = reverb(mix(chime(52, 1.4, 0.55, 0.5), at(1.6, chime(51, 1.4, 0.45, 0.5), 0.12), at(1.6, breath(0.6, False, 0.4, 300, 1800), 0.3)), 0.9, 0.5)
    # the room
    S["dark"] = reverb(mix(clack(1.0, 700), at(0.6, thump(0.4, 50, 1.0, 0.3), 0.02), at(1.6, osc(sweep(240, 40, 1.2), 1.2, "saw") * env(1.2, decay=0.4) * 0.22, 0.08), at(1.6, lowpass(noise(1.2), 300) * env(1.2, decay=0.5) * 0.3, 0.1)), 1.0, 0.5)
    t = t_(0.18)
    S["flicker"] = mix(clack(0.5, 1200), band(np.sign(np.sin(2 * np.pi * 120 * t)) * 0.4, 200, 3000) * env(0.18, decay=0.06) * 0.6)
    d = 2.0
    S["slam_warn"] = reverb(mix(lowpass(noise(1.6), 160) * env(1.6, a=1.0, decay=None, release=0.2) * 1.2, osc(sweep(35, 55, 1.6), 1.6, "saw") * env(1.6, a=0.9, release=0.2) * 0.35, at(d, bubbles(14, 1.2, 200, 600, 0.08, 0.35), 0.3)), 0.9, 0.5)
    S["slam"] = reverb(mix(boom(1.4, 70, 20, 1.2), splash(1.6, 0.9), at(1.8, metal(0.8, 180, 0.4), 0.05), at(1.8, band(noise(0.5), 200, 2000) * env(0.5, decay=0.15) * 0.6, 0.0)), 1.0, 0.55)
    # a Hunt (you're the Murk)
    S["echo"] = reverb(mix(osc(1400, 0.6) * env(0.6, a=0.005, decay=0.18) * 0.5, osc(sweep(1400, 700, 0.6), 0.6) * env(0.6, a=0.005, decay=0.25) * 0.25, at(1.6, osc(1400, 0.4) * env(0.4, decay=0.12) * 0.18, 0.45), at(1.6, osc(1400, 0.3) * env(0.3, decay=0.1) * 0.08, 0.9)), 1.0, 0.65)
    S["dash"] = mix(under(whoosh(0.6, 200, 2200, 0.9), 1400), at(0.8, bubbles(8, 0.5, 400, 1200, 0.03, 0.25), 0.05))
    S["grab"] = reverb(mix(splash(0.8, 0.8), at(0.8, thump(0.2, 90, 0.8, 0.6), 0.02), at(0.8, lowpass(growl(0.5, 60, 0.5), 900), 0.08)), 0.8, 0.45)
    S["miss"] = mix(whoosh(0.35, 600, 4000, 0.5), at(0.5, wet(0.25, 500, 3000, 0.3, 0.05), 0.12))
    d = 2.0
    S["catch"] = reverb(mix(strings_hit(1.0, 0.6, 84), splash(1.0, 0.7), at(d, under(boom(1.0, 55, 22, 0.8), 500), 0.3)), 1.0, 0.5)
    S["escape"] = reverb(mix(whoosh(1.2, 300, 3000, 0.6), at(1.6, wet(0.8, 300, 3000, 0.35, 0.3), 0.5), at(1.6, chime(64, 0.8, 0.25, 0.6), 0.6)), 0.9, 0.5)
    S["tip"] = reverb(mix(thump(0.25, 100, 0.8, 0.6), creak(0.3, 300, 200, 0.3, 0.8), at(1.0, splash(0.7, 0.7), 0.12)), 0.7, 0.4)
    # stages
    S["exit"] = reverb(mix(chime(76, 1.0, 0.5), at(1.2, chime(83, 0.9, 0.4), 0.12)), 0.7, 0.45)
    d = 2.4
    k = int(SR * 2.0)
    rush = lowpass(noise(2.0), 2800) * np.linspace(0.3, 1, k) * env(2.0, a=0.2, decay=None, release=0.6)
    S["whoosh"] = mix(rush * 0.7, at(d, whoosh(1.4, 300, 5000, 0.5), 0.5), at(d, bubbles(10, 0.8, 500, 1500, 0.06, 0.15), 1.4))
    d = 2.8
    S["win"] = reverb(mix(*[at(d, chime(m, 1.3, 0.5), i * 0.15) for i, m in enumerate([69, 72, 76, 81, 84])], at(d, chord([57, 64, 69], 1.6, "saw", 2200, 0.25), 0.6), at(d, shimmer(1.2, 3000, 8000, 12, 0.2), 0.5)), 1.0, 0.5)
    d = 3.0
    S["fail"] = reverb(mix(strings_hit(1.2, 0.55, 76), at(d, under(boom(1.6, 50, 20, 0.8), 400), 0.3), at(d, braam(29, 2.0, 0.6), 0.4), at(d, chime(45, 2.0, 0.5, 0.5), 0.45)), 1.0, 0.5)
    d = 3.4
    S["boss"] = reverb(mix(lowpass(noise(1.4), 150) * env(1.4, a=0.8, release=0.4) * 1.0, at(d, braam(28, 2.2, 0.8), 1.0), at(d, strings_hit(1.6, 0.45, 83), 1.05), at(d, lowpass(growl(1.6, 36, 0.8), 500), 1.2), at(d, splash(1.4, 0.6), 1.0)), 1.0, 0.55)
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
        mp3 = os.path.join(out, f"sfx_hush_{name}.mp3")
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
