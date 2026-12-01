"""Silkweb Spider Solitaire sound pack — all original, all synthesized (numpy + scipy). It reuses the instrument and
mixing studio of scripts/gen_gin_audio.py (exec-sliced up to its tracks) and composes a different, calm chamber and
acoustic world for a quiet game of patience:
  lobby    — solo piano and soft strings (calm)
  nocturne — a piano nocturne: rolling left hand, singing right hand, strings under it
  harp     — harp arpeggios and a wooden flute in 3/4
  strings  — a pizzicato string piece with celesta
  guitar   — fingerstyle nylon guitar with a clarinet tune and a soft shaker
  celesta  — a celesta lullaby in 3/4 over piano and pad
  cello    — a bowed cello melody over piano arpeggios
  drift    — an ambient electric piano and vibes drift, no drums
Effects: pick, place, flip, deal, run (a run completes), win, undo, hint, deny, click, coin, shuffle, select, stock.

usage: python scripts/gen_spider_audio.py <out-wav-dir> [--mp3 public/audio/arcade] [names...]
"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
_src = open(os.path.join(HERE, "gen_gin_audio.py"), encoding="utf-8").read()
exec(_src[: _src.index("\ndef t_smoky():")])
META = {"music": {}, "sfx": []}  # noqa: F811
_write_gin = write_wav  # noqa: F821


def write_wav(name, y, peak=None):  # noqa: F811  (the studio names its music music_gin_*: this pack is music_spider_*)
    if name.startswith("music_gin_"): name = "music_spider_" + name[len("music_gin_"):]
    return _write_gin(name, y, peak)


# ---------------------------------------------------------------- extra instruments
@lru_cache(maxsize=None)  # noqa: F821
def harp(m, dur, vel=0.8):
    f = midi(m); n = ns(dur + 1.6)  # noqa: F821
    s = ks(f, dur + 1.6, 0.9988, 0.9, seed=m + 31, pick=0.11)  # noqa: F821
    s = lp(s, 6500)  # noqa: F821
    return s * release(n, dur + 1.2, 0.4) * 0.5 * vel  # noqa: F821


@lru_cache(maxsize=None)  # noqa: F821
def bowed(m, dur, vel=0.8):
    f = midi(m); n = ns(dur + 0.3); t = tt(n)  # noqa: F821
    v = 1 + 0.008 * np.sin(2 * np.pi * 5.4 * t) * np.clip((t - 0.25) / 0.3, 0, 1)  # noqa: F821
    src = saw_add(f * v, n, 6000)  # noqa: F821
    y = pk(pk(lp(src, 2600), 280, 5, 1.2), 1150, 4, 1.5)  # noqa: F821
    y += bp(nz(n, rng(f"bow{m}")), 900, 3500) * 0.025  # noqa: F821
    return y * attack(n, 0.12) * release(n, dur, 0.18) * 0.34 * (0.6 + 0.4 * vel)  # noqa: F821


def celesta(m, dur, vel=0.8): return vibes(m, dur, vel, False)  # noqa: F821


def pizz(m, dur, vel=0.8):
    return bass(m, min(dur, 0.35), vel)  # noqa: F821  (a plucked upright reads as pizzicato low strings)


def pad_chord(S, c, bar, bt, ln, lo=55, g=0.5, pan=0.2):
    for k, m in enumerate(voicing(c, lo, lo + 14)):  # noqa: F821
        S.put("music", pad(int(m), round(ln * S.beat, 3), 0.8), S.T(bar, bt), g, pan - k * 0.1, 0.35)  # noqa: F821


def arpeggio(S, ch, bars, inst, pattern, lo=43, g=0.45, pan=-0.15, vel=0.6, rv=0.3):
    """broken chords: pattern = list of (beat offset, chord-tone index, length in beats); index 0 is the bass root"""
    for b, bt, c, ln in ch:  # noqa: F821
        if b >= bars: break
        root = near(chord(c)[0], lo + 5, lo, lo + 12)  # noqa: F821
        tn = sorted(near(pc, root + 12, root, root + 24) for pc in tones(c))  # noqa: F821
        notes = [root] + tn + [x + 12 for x in tn]
        for off, idx, d in pattern:
            if off >= ln: continue
            m = notes[min(idx, len(notes) - 1)]
            S.put("music", inst(int(m), round(d * S.beat, 3), round(vel, 2)), S.T(b, bt + off), g, pan, rv)


def soft_kit(S, bars, beats=4, g=1.0):
    for b in range(bars):
        for k in range(beats * 2): S.put("drums", shaker(), S.T(b, k / 2), (0.22 if k % 2 else 0.16) * g, -0.3, 0.03)  # noqa: F821
        S.put("drums", kick(0.45), S.T(b, 0), 0.4 * g, 0, 0)  # noqa: F821


def three_part(S, ch1, form, lead, kw, alt, alt_kw, seed, lo=64, hi=84, dens=0.5, longs=True):
    """A: the tune; B: the tune again in another voice with a new second half; C: a variation over the form"""
    a = melody(S, ch1, 0, form, seed, dens, lo, hi, longs=longs)  # noqa: F821
    play_line(S, a, lead, 0.55, 0.08, 0.32, 0.75, kw)  # noqa: F821
    b = [(x + form, bt, m, d) for x, bt, m, d in a if x < form // 2] + [(x + form, bt, m, d) for x, bt, m, d in melody(S, ch1, form // 2, form - form // 2, seed + 5, dens, lo, hi, longs=longs)]  # noqa: F821
    play_line(S, b, alt, 0.5, -0.1, 0.32, 0.72, alt_kw)  # noqa: F821
    c = [(x + 2 * form, bt, m, d) for x, bt, m, d in melody(S, ch1, 0, form, seed + 11, dens * 0.9, lo + 2, hi + 2, longs=longs)]  # noqa: F821
    play_line(S, c, lead, 0.5, 0.12, 0.34, 0.72, kw)  # noqa: F821


# ---------------------------------------------------------------- the tracks
def t_lobby():
    form = ["Fmaj7", "Dm9", "Bbmaj7", "C7sus", "Am7", "Dm7", "Gm7", "C9"]
    bars = 4 * len(form)
    S = Song("lobby_calm", 80, bars, 4, 0.0, 2.2, 3.0)  # noqa: F821
    ch = chart(tile(form, bars), 4)  # noqa: F821
    arpeggio(S, ch, bars, piano, [(0, 0, 3.5), (1, 2, 2.5), (2, 3, 1.8), (3, 2, 1)], 41, 0.45, -0.15, 0.55)  # noqa: F821
    for b, bt, c, ln in ch: pad_chord(S, c, b, bt, ln, 57, 0.35)
    for i, rep in enumerate((0, 8, 16, 24)):
        line = melody(S, chart(form, 4), 0, 8, 2100 + i * 3, 0.42, 65, 84, longs=True)  # noqa: F821
        play_line(S, [(b + rep, bt, m, d) for b, bt, m, d in line], piano if i % 2 == 0 else celesta, 0.55, 0.12, 0.34, 0.62)  # noqa: F821
    S.render(-20.5)


def t_nocturne():
    form = ["Ebmaj7", "Cm9", "Abmaj7", "Bb7sus Bb7", "Gm7", "Cm7", "Fm9", "Bb7", "Ebmaj7", "Ab9", "Gm7 C7b9", "Fm7 Bb7"]
    bars = 3 * len(form)
    S = Song("nocturne_action", 68, bars, 4, 0.0, 2.4, 3.2)  # noqa: F821
    ch = chart(tile(form, bars), 4)  # noqa: F821
    pat = [(k * 0.5, [0, 2, 3, 4, 5, 4, 3, 2][k], 1.6) for k in range(8)]
    arpeggio(S, ch, bars, piano, pat, 39, 0.42, -0.18, 0.5)  # noqa: F821
    for b, bt, c, ln in ch: pad_chord(S, c, b, bt, ln, 55, 0.25, 0.25)
    three_part(S, chart(form, 4), len(form), piano, {}, bowed, {}, 3307, 63, 82, 0.4)  # noqa: F821
    S.render(-20.0)


def t_harp():
    form = ["D", "Bm", "G", "A", "D", "F#m", "G", "A7", "Bm", "G", "Em", "A7sus A7"]
    bars = 4 * len(form)
    S = Song("harp_action", 132, bars, 3, 0.0, 2.0, 2.8)  # noqa: F821
    ch = chart(tile(form, bars), 3)  # noqa: F821
    arpeggio(S, ch, bars, harp, [(0, 0, 2.8), (1, 2, 1.8), (1.5, 3, 1.5), (2, 4, 1), (2.5, 3, 0.8)], 38, 0.5, -0.2, 0.7)
    for b, bt, c, ln in ch: S.put("bass", bass(int(near(chord(c)[0], 38, 31, 45)), round(2.6 * S.beat, 3), 0.6), S.T(b, bt), 0.6, 0, 0.1)  # noqa: F821
    three_part(S, chart(form, 3), len(form), horn, {"kind": "flute"}, celesta, {}, 4409, 69, 88, 0.5)  # noqa: F821
    for b in range(bars):
        if b % 2 == 0: S.put("drums", shaker(), S.T(b, 1), 0.12, 0.4, 0.05)  # noqa: F821
    S.render(-20.0)


def t_strings():
    form = ["Am", "F", "C", "G", "Am", "Dm", "E7", "Am", "F", "G", "Em", "Am", "Dm", "G7", "Cmaj7", "E7"]
    bars = 3 * len(form)
    S = Song("strings_action", 104, bars, 4, 0.0, 1.8, 2.6)  # noqa: F821
    ch = chart(tile(form, bars), 4)  # noqa: F821
    for b, bt, c, ln in ch:
        r = near(chord(c)[0], 40, 33, 46)  # noqa: F821
        for off, m in ((0, r), (1, r + 7), (2, r + 12), (3, r + 7)): S.put("bass", pizz(int(m), round(0.6 * S.beat, 3), 0.7), S.T(b, bt + off), 0.7, -0.1, 0.12)
        v = voicing(c, 55, 70)  # noqa: F821
        for off in (0.5, 1.5, 2.5, 3.5):
            for k, m in enumerate(v): S.put("music", pizz(int(m + 12), round(0.3 * S.beat, 3), 0.55), S.T(b, bt + off) + k * 0.008, 0.28, 0.3 - k * 0.15, 0.22)
        pad_chord(S, c, b, bt, ln, 52, 0.3, 0.1)
    three_part(S, chart(form, 4), len(form), celesta, {}, bowed, {}, 5507, 67, 86, 0.55)  # noqa: F821
    S.render(-19.5)


def t_guitar():
    form = ["G", "Em", "C", "D", "G", "Bm", "C", "D7", "Em", "C", "G", "D", "C", "Am7", "D7sus D", "G"]
    bars = 3 * len(form)
    S = Song("guitar_action", 96, bars, 4, 0.0, 1.6, 2.4)  # noqa: F821
    ch = chart(tile(form, bars), 4)  # noqa: F821
    pat = [(0, 0, 1.8), (0.5, 2, 1.2), (1, 3, 1.2), (1.5, 4, 1), (2, 1, 1.8), (2.5, 2, 1.2), (3, 3, 1), (3.5, 4, 0.8)]
    arpeggio(S, ch, bars, nylon, pat, 40, 0.52, -0.25, 0.65, 0.18)  # noqa: F821
    soft_kit(S, bars, 4, 0.8)
    three_part(S, chart(form, 4), len(form), horn, {"kind": "clarinet"}, horn, {"kind": "flute"}, 6611, 64, 82, 0.5)  # noqa: F821
    S.render(-19.5)


def t_celesta():
    form = ["C", "Am", "F", "G", "C", "Em", "F", "G7", "Am", "F", "C", "G", "F", "G", "C", "C"]
    bars = 4 * len(form)
    S = Song("celesta_action", 120, bars, 3, 0.0, 2.2, 3.0)  # noqa: F821
    ch = chart(tile(form, bars), 3)  # noqa: F821
    arpeggio(S, ch, bars, piano, [(0, 0, 2.6), (1, 2, 1.6), (2, 3, 1)], 40, 0.42, -0.15, 0.5)  # noqa: F821
    for b, bt, c, ln in ch: pad_chord(S, c, b, bt, ln, 57, 0.28)
    three_part(S, chart(form, 3), len(form), celesta, {}, harp, {}, 7713, 72, 91, 0.55)  # noqa: F821
    S.render(-20.5)


def t_cello():
    form = ["Dm", "Bb", "Gm", "A7", "Dm", "F", "C", "A7", "Bb", "Gm", "Dm", "A7"]
    bars = 3 * len(form)
    S = Song("cello_action", 72, bars, 4, 0.0, 2.4, 3.2)  # noqa: F821
    ch = chart(tile(form, bars), 4)  # noqa: F821
    pat = [(k * 0.5, [0, 2, 3, 4, 3, 2, 3, 2][k], 1.4) for k in range(8)]
    arpeggio(S, ch, bars, piano, pat, 38, 0.4, 0.15, 0.48)  # noqa: F821
    for b, bt, c, ln in ch: pad_chord(S, c, b, bt, ln, 57, 0.22, -0.2)
    three_part(S, chart(form, 4), len(form), bowed, {}, horn, {"kind": "clarinet"}, 8819, 50, 69, 0.42)  # noqa: F821
    S.render(-20.0)


def t_drift():
    form = ["Dmaj9", "Bm9", "Gmaj7#11", "A13", "F#m7", "Bm9", "Em9", "A7sus"]
    bars = 4 * len(form)
    S = Song("drift_action", 70, bars, 4, 0.0, 2.6, 3.4)  # noqa: F821
    ch = chart(tile(form, bars), 4)  # noqa: F821
    for b, bt, c, ln in ch:
        for k, m in enumerate(voicing(c, 52, 69)): S.put("music", epiano(int(m), round(ln * S.beat * 0.95, 3), 0.55), S.T(b, bt) + k * 0.02, 0.34, -0.2 + k * 0.13, 0.32)  # noqa: F821
        pad_chord(S, c, b, bt, ln, 57, 0.4, 0.0)
        S.put("bass", bass(int(near(chord(c)[0], 38, 31, 45)), round(3.5 * S.beat, 3), 0.55), S.T(b, bt), 0.7, 0, 0.12)  # noqa: F821
    for i, rep in enumerate((0, 8, 16, 24)):
        line = melody(S, chart(form, 4), 0, 8, 9900 + i * 7, 0.35, 69, 88, longs=True)  # noqa: F821
        play_line(S, [(b + rep, bt, m, d) for b, bt, m, d in line], vibes if i % 2 == 0 else celesta, 0.5, 0.2, 0.4, 0.6)  # noqa: F821
    S.render(-20.5, warm=8500)


TRACKS = {"lobby": t_lobby, "nocturne": t_nocturne, "harp": t_harp, "strings": t_strings, "guitar": t_guitar, "celesta": t_celesta, "cello": t_cello, "drift": t_drift}  # noqa: F811


# ---------------------------------------------------------------- effects
def sfx():  # noqa: F811
    out = {}

    def swish(d=0.08, lo=1500, hi=7000, g=0.5, seed=0, curve=2.0):
        n = ns(d); t = tt(n)  # noqa: F821
        e = (t / d) ** 0.4 * (1 - t / d) ** curve
        return bp(nz(n, rng(f"ssw{seed}")), lo, hi) * e * g  # noqa: F821

    def tick(f=2600, d=0.03, g=0.5, seed=0):
        n = ns(d); t = tt(n)  # noqa: F821
        return (bp(nz(n, rng(f"stk{seed}")), f * 0.6, f * 1.6) * np.exp(-t / 0.004) + np.sin(2 * np.pi * f * 0.45 * t) * np.exp(-t / 0.006) * 0.3) * g  # noqa: F821

    def velvet(d=0.12, g=0.6, seed=0):
        n = ns(d); t = tt(n)  # noqa: F821
        return (lp(nz(n, rng(f"vel{seed}")), 700) * np.exp(-t / 0.018) * 0.9 + np.sin(2 * np.pi * 150 * t) * np.exp(-t / 0.025) * 0.5) * g  # noqa: F821

    def mix(total, parts):
        y = np.zeros(ns(total))  # noqa: F821
        for x, at, g in parts:
            i = ns(at); k = min(len(x), len(y) - i)  # noqa: F821
            if k > 0: y[i:i + k] += x[:k] * g
        return y

    out["pick"] = mix(0.18, [(swish(0.09, 1800, 7500, 0.45, 1, 1.2), 0, 1), (tick(3200, 0.02, 0.25, 2), 0.0, 1)])
    out["place"] = mix(0.22, [(swish(0.05, 1500, 6000, 0.35, 3), 0, 1), (velvet(0.12, 0.6, 4), 0.04, 1), (tick(2300, 0.03, 0.35, 5), 0.045, 1)])
    out["flip"] = mix(0.16, [(swish(0.045, 2500, 9000, 0.45, 6), 0, 1), (tick(3500, 0.02, 0.4, 7), 0.04, 1)])
    out["deal"] = mix(0.15, [(swish(0.06, 2000, 8500, 0.5, 8), 0, 1), (tick(2900, 0.025, 0.3, 9), 0.05, 1)])
    out["select"] = mix(0.08, [(tick(3600, 0.03, 0.3, 10), 0, 1)])
    out["click"] = mix(0.1, [(tick(2100, 0.03, 0.4, 11), 0, 1), (celesta(96, 0.05, 0.4)[:ns(0.08)], 0, 0.12)])  # noqa: F821
    out["deny"] = mix(0.3, [(velvet(0.16, 0.7, 12), 0, 1), (piano(38, 0.12, 0.5), 0, 0.35)])  # noqa: F821
    out["undo"] = mix(0.35, [(swish(0.22, 900, 5000, 0.5, 13, 0.6)[::-1].copy(), 0, 1), (celesta(79, 0.15, 0.5), 0.12, 0.25)])  # noqa: F821
    out["hint"] = mix(2.0, [(celesta(m, 0.3, 0.6), i * 0.07, 0.4) for i, m in enumerate((84, 88, 91))])  # noqa: F821
    out["coin"] = mix(1.9, [(celesta(m, 0.25, 0.9), i * 0.08, 0.55) for i, m in enumerate((88, 95))])  # noqa: F821
    out["stock"] = mix(0.6, [(swish(0.3, 700, 4000, 0.5, 14, 1.0), 0, 1), (velvet(0.12, 0.4, 15), 0.25, 1)])
    # a run completes: a harp glissando up the scale and a bell on top
    gl = [62, 64, 66, 67, 69, 71, 73, 74, 76, 78, 79, 81, 83, 86]
    out["run"] = mix(2.4, [(harp(m, 0.4, 0.75), i * 0.035, 0.45) for i, m in enumerate(gl)] + [(celesta(m, 0.6, 0.8), 0.52, 0.4) for m in (86, 90, 93)])
    # the win: strings swell, harp, celesta sparkle
    win = [(pad(m, 2.2, 0.9) * 2.2, 0.15, 1.0) for m in (50, 57, 62, 66, 69)]  # noqa: F821
    win += [(harp(m, 0.5, 0.8), 0.1 + i * 0.045, 0.45) for i, m in enumerate([62, 66, 69, 74, 78, 81, 86, 90])]
    win += [(celesta(m, 0.5, 0.8), 0.6 + i * 0.12, 0.45) for i, m in enumerate((86, 90, 93, 98))]
    win += [(piano(m, 1.8, 0.8), 0.15, 0.4) for m in (38, 50, 57, 62)]  # noqa: F821
    out["win"] = mix(3.6, win)
    # shuffle: a riffle that speeds up, then the bridge
    parts, tp = [], 0.0
    for i in range(44):
        tp += 0.027 - 0.011 * (i / 44)
        parts.append((tick(2500 + (i % 5) * 280, 0.02, 0.3, 20 + i), tp, 1.0))
    parts.append((swish(0.34, 800, 4800, 0.55, 99, 1.2), tp + 0.05, 1.0))
    parts.append((velvet(0.12, 0.5, 98), tp + 0.4, 1.0))
    out["shuffle"] = mix(tp + 0.7, parts)
    for k, y in out.items():
        y = fade(np.asarray(y, dtype=np.float64), 0.0005, 0.03)  # noqa: F821
        write_wav(f"sfx_spider_{k}", np.stack([y, y]), peak=0.85 if k not in ("select", "click", "deal", "pick", "place", "flip") else 0.62)  # noqa: F821
        META["sfx"].append(k)
        print("sfx", k, flush=True)


if __name__ == "__main__":
    import json
    import time
    t0 = time.time()
    if not ONLY or "sfx" in ONLY: sfx()  # noqa: F821
    for k, fn in TRACKS.items():
        if ONLY and k not in ONLY and "music" not in ONLY: continue  # noqa: F821
        fn()
    for k, v in META["music"].items():
        v["name"] = "music_spider_" + k
    with open(os.path.join(OUT, "manifest_spider.json"), "w") as fh: json.dump(META, fh, indent=1)  # noqa: F821
    for k, v in META["music"].items(): print(f'  "a:spider_{k}": {{ loop: {v["loop"]} }},')
    print("done in %.1fs" % (time.time() - t0))
