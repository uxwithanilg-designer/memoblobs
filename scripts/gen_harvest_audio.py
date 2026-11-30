"""Blade Harvest sound pack — all new music for this game: a festival-drum home theme and one driving track per market
(twenty), built on a TAIKO groove (big festival drums, rim clicks and shakers) with a different lead each: harp and koto
plucks, bamboo flute, bright synth, electric piano, slap bass, acid lines, brass stabs. Each market has its own key,
tempo (118–150 bpm) and tune. Effects: the blade whoosh, a juicy slice (a crisp cut and a wet squelch), a juice splat,
a toss from below, the thorn bomb (a fizzing fuse, then a deep boom), frost (an icy shimmer), a frenzy basket, the gold
pumpkin's clang, a combo fanfare (pitched up for bigger combos), win, lose, star, world complete and the stage open. All
original, all synthesised. Panned to where it happens.

usage: python scripts/gen_harvest_audio.py <momo/tools> <out-wav-dir> [--mp3 <public/audio/arcade>] [names...]
  Files: music_harvest_<key>_<action|calm>, sfx_harvest_<name>.
"""
import os
import random

HERE = os.path.dirname(os.path.abspath(__file__))
_kiko = open(os.path.join(HERE, "gen_kiko_audio.py"), encoding="utf-8").read()
exec(_kiko[: _kiko.index(chr(10) + "def run_music():")])
exec(_kiko[_kiko.index(chr(10) + "def st2(y)"): _kiko.index(chr(10) + "def sfx():")])
STYLES.clear()  # noqa: F821
META = {"music": {}, "sfx": {}}  # noqa: F811

SCALES = {"maj": [0, 2, 4, 5, 7, 9, 11], "min": [0, 2, 3, 5, 7, 8, 10], "dor": [0, 2, 3, 5, 7, 9, 10], "lyd": [0, 2, 4, 6, 7, 9, 11],
          "mix": [0, 2, 4, 5, 7, 9, 10], "hmin": [0, 2, 3, 5, 7, 8, 11], "pent": [0, 2, 3, 7, 8]}


def tune(root, mode, seed):
    """a 32-note hook: motif A, a lifted B, A with a new ending, and a cadence home"""
    sc, r = SCALES[mode], random.Random(seed)
    deg = lambda d: root + 12 * (d // len(sc)) + sc[d % len(sc)]
    walk, d = [], r.choice([0, 2, 4])
    for _ in range(8):
        walk.append(d); d = max(-2, min(9, d + r.choice([-2, -1, 1, 1, 2, 2, 3])))
    a = walk
    b = [x + r.choice([2, 3]) for x in walk[:6]] + [walk[6] + 1, walk[7] + 2]
    a2 = walk[:5] + [walk[5] + 1, walk[6] - 1, walk[4]]
    c = [walk[0] + 4, walk[1] + 3, walk[2] + 2, walk[3] + 1, 2, 1, -1, 0]
    return [deg(x) for x in a + b + a2 + c]


# name: (bpm, prog, hook, lead, stabs, bass, kit, lo, pad, second)
def kit_fest(S, bar):
    """the festival kit: taiko on the downbeats and pushes, rim clicks, shakers, a kick under it all"""
    S.kick(k_kick(110, 46, 0.03, 0.25, 0.25, 1.3, 0.45), bar, 0, 0.7)
    S.kick(k_kick(110, 46, 0.03, 0.25, 0.25, 1.3, 0.45), bar, 8, 0.55)
    for st_ in (0, 6, 10): S.put("drums", k_taiko(64 if st_ == 0 else 72), S.T(bar, st_), 0.42 if st_ == 0 else 0.3, -0.2 if st_ == 6 else 0.2, 0.18)
    if bar % 2: S.put("drums", k_taiko(80), S.T(bar, 14), 0.28, 0.3, 0.18)
    for st_ in (4, 12): S.put("drums", k_rim(), S.T(bar, st_), 0.3, 0.25, 0.12)
    for st_ in range(0, 16, 2): S.put("drums", k_shaker(), S.T(bar, st_ + 1), 0.13, -0.4)


def board_styles():
    T_ = lambda k, root, mode: notes(tune(root, mode, sum(map(ord, k)) * 277 + 31))
    harp = lambda m, d: i_harp(m, 0.5)
    koto = lambda m, d: i_pluck(m, 0.35, 5200.0, 420.0, 0.04, 0.3)
    bright = lambda m, d: i_ssaw(m, min(d, 0.3), 5200.0)
    piano = lambda m, d: i_epiano(m, min(d, 0.5))
    acid = lambda m, d: i_acid(m, min(d, 0.25))
    R = [
        lambda k: (126, ["Am", "F", "G", "Em"], T_(k, 81, "pent"), lambda m, d: flute(m, d), stabs(koto, (2, 6, 10, 14), 0.12), bass_pulse(820.0), kit_fest, 33, lambda m, d: i_strings(m, d, 0.25, False, 3400.0), harp),
        lambda k: (132, ["Dm", "Bb", "C", "A"], T_(k, 74, "hmin"), koto, stabs(harp, (3, 7, 11, 15), 0.1), bass_pulse(900.0), kit_fest, 26, lambda m, d: i_strings(m, d, 0.3, False, 3000.0), lambda m, d: flute(m, d)),
        lambda k: (138, ["C", "G", "Am", "F"], T_(k, 84, "maj"), bright, stabs(koto, (2, 6, 10, 14), 0.12), bass_pulse(950.0), kit_fest, 36, lambda m, d: i_strings(m, d, 0.2, False, 3600.0), harp),
        lambda k: (122, ["Em", "C", "D", "B"], T_(k, 76, "hmin"), harp, stabs(lambda m, d: mono(i_brass(m, d, True, 2600.0)), (4, 12), 0.1), bass_sub, kit_fest, 28, lambda m, d: i_choir(m, d, 0.5), lambda m, d: flute(m, d)),
        lambda k: (144, ["F", "Dm", "Bb", "C"], T_(k, 77, "pent"), piano, stabs(koto, (2, 6, 10, 14), 0.11), bass_pulse(1000.0), kit_fest, 29, lambda m, d: i_strings(m, d, 0.25, False, 3200.0), bright),
        lambda k: (128, ["Gm", "Eb", "F", "D"], T_(k, 79, "dor"), acid, stabs(harp, (3, 7, 11, 15), 0.1), bass_sub, kit_fest, 31, lambda m, d: i_choir(m, d, 0.5), koto),
        lambda k: (150, ["A", "F#m", "D", "E"], T_(k, 81, "maj"), lambda m, d: flute(m, d), stabs(bright, (2, 6, 10, 14), 0.1), bass_pulse(1050.0), kit_fest, 33, lambda m, d: i_strings(m, d, 0.2, False, 3800.0), piano),
        lambda k: (118, ["Cm", "Ab", "Bb", "G"], T_(k, 72, "hmin"), koto, stabs(lambda m, d: mono(i_brass(m, d, True, 2400.0)), (4, 12), 0.12), bass_sub, kit_fest, 24, lambda m, d: i_choir(m, d, 0.6), harp),
        lambda k: (136, ["D", "Bm", "G", "A"], T_(k, 86, "pent"), harp, stabs(piano, (2, 6, 10, 14), 0.1), bass_pulse(880.0), kit_fest, 38, lambda m, d: i_strings(m, d, 0.25, False, 3400.0), bright),
        lambda k: (140, ["Em", "G", "D", "C"], T_(k, 76, "dor"), bright, stabs(acid, (2, 6, 10, 14), 0.08), bass_pulse(960.0), kit_fest, 28, lambda m, d: i_choir(m, d, 0.5), lambda m, d: flute(m, d)),
    ]
    keys = ["sunrise", "patch", "melon", "berry", "tropic", "market", "citrus", "pumpkin", "garden", "moon", "festival", "jungle", "frost", "desert", "cherry", "storm", "rainbow", "volcano", "isle", "grand"]
    out = {}
    for n, key in enumerate(keys):
        spec = list(R[n % len(R)](key))
        if n >= len(R): spec[0] = spec[0] + 6
        out[key] = tuple(spec)
    return out


def make_style(spec):
    bpm, prog, hook, lead, chords, bass, kit, lo, pad, second = spec
    def fn(S, act): runner(S, prog, hook, lead, chords, bass, kit, lo, pad=pad, second=second)
    return fn


def st_title(S, act):
    # the harvest festival theme: slow taiko, a bamboo flute melody and warm strings
    prog = ["Am", "F", "C", "G", "Am", "F", "G", "E"]
    hook = notes(tune(81, "pent", 6173))
    for bar, c in enumerate(prog):
        r = root(c, 36)
        for m in vc(c, 55): S.put("music", i_strings(m, S.st * 15, 0.5, False, 2600.0), S.T(bar, 0), 0.08, 0, 0.3)
        S.put("music", i_bass(r, S.st * 6, 600.0, 0.12, 0.6, 1.2), S.T(bar, 0), 0.22, 0, 0)
        S.put("drums", k_taiko(62), S.T(bar, 0), 0.4, 0, 0.25)
        if bar % 2: S.put("drums", k_taiko(74), S.T(bar, 10), 0.28, 0.2, 0.2)
        for st_ in (4, 12): S.put("drums", k_shaker(), S.T(bar, st_), 0.08, -0.3)
    S.seq("music", lambda m, d: flute(m, d), hook, 0, 0.3, 0.12, 0.3, 0.2)


SPECS = board_styles()
for key, spec in SPECS.items():
    style(key, spec[0], 16, spec[0], 16, 1.3, 1.3, sc=(0.04, 0.0), bal_a=(0.0, 0.0, -1.0), bal_c=(0.0, 0.0, -1.0))(make_style(spec))
style("title", 92, 8, 92, 8, 1.6, 1.6, sc=(0.0, 0.0), bal_a=(0.0, 0.0, -1.0), bal_c=(-2.0, 0.0, -2.0))(st_title)


def run_music():
    for key, spec in STYLES.items():
        act = key != "title"
        v = "action" if act else "calm"
        if ONLY and not ({key, f"{key}_{v}", "music"} & ONLY): continue
        bpm, bars, rt, sc, sw, dl, bal = spec["a" if act else "c"]
        S = Song(f"harvest_{key}_{v}", bpm, bars, rt, sw)
        spec["fn"](S, act)
        S.render(-17.0 if act else -17.5, sc, None, 0.55, dl, tag=v, bal=bal)
        print("music", key, round(bars * 4 * 60 / bpm, 6), flush=True)


def sfx():
    if ONLY and "sfx" not in ONLY: return
    S_ = {}

    def glassy(f, d, dec, bright=1.0):
        m = ns(d); t = tt(m)
        w = np.sin(2 * np.pi * f * t) + 0.45 * bright * np.sin(2 * np.pi * 2.76 * f * t) * np.exp(-t / 0.05) + 0.25 * np.sin(2 * np.pi * 5.4 * f * t) * np.exp(-t / 0.02)
        return w * env(m, 0.001, dec)

    def clay_tok(m, dec=0.12):
        # a soft clay knock: a short marimba body plus a muffled thud
        n = ns(0.35); y = np.zeros(n)
        put(y, i_marimba(m, 0.3), 0, 0.55)
        put(y, lp(nz(ns(0.05)), 900) * env(ns(0.05), 0.001, 0.015), 0, 0.35)
        put(y, np.sin(2 * np.pi * np.cumsum(180 * (0.7 ** (tt(ns(0.08)) / 0.08))) / SR) * env(ns(0.08), 0.001, 0.03), 0, 0.3)
        return y

    def pluck(m, dec=0.25, bright=6000.0):
        return mono(i_pluck(m, dec, bright, 500.0, 0.05, 0.25))

    def knock(m, d=0.12, g=0.5):
        n_ = ns(0.25); y_ = np.zeros(n_)
        put(y_, i_marimba(m, d), 0, g); put(y_, lp(nz(ns(0.03)), 1600) * env(ns(0.03), 0.001, 0.01) * 0.35, 0, 1.0)
        return y_

    def chirp(f0, f1, d, g):
        n_ = ns(d); t_ = tt(n_)
        return np.sin(2 * np.pi * np.cumsum(f0 * ((f1 / f0) ** (t_ / d))) / SR) * env(n_, 0.003, d * 0.4) * g

    def plop(f, d=0.12, g=0.5):
        # a round water-drop "plop": a fast upward sine sweep with a soft body
        n_ = ns(d + 0.1); t_ = tt(n_)
        return np.sin(2 * np.pi * np.cumsum(f * (1 + 1.6 * np.minimum(1, t_ / d))) / SR) * env(n_, 0.001, d * 0.45) * g

    # whoosh: the blade through the air
    n = ns(0.3); y = np.zeros(n)
    put(y, bp(nz(ns(0.2)), 900, 6000) * env(ns(0.2), 0.02, 0.08) * 0.45, 0, 1.0)
    S_["whoosh"] = y
    # slice: a crisp cut and a wet squelch
    n = ns(0.45); y = np.zeros(n)
    put(y, bp(nz(ns(0.05)), 3000, 11000) * env(ns(0.05), 0.001, 0.015) * 0.7, 0, 1.0)
    put(y, lp(nz(ns(0.18)), 1400) * env(ns(0.18), 0.004, 0.06) * 0.6, 0.01, 1.0)
    put(y, chirp(900, 300, 0.12, 0.15), 0.01, 1.0)
    S_["slice"] = y
    # splat: juice hitting the wall
    n = ns(0.35); y = np.zeros(n)
    put(y, lp(nz(ns(0.2)), 900) * env(ns(0.2), 0.002, 0.07) * 0.6, 0, 1.0); put(y, plop(220, 0.05, 0.3), 0, 1.0)
    S_["splat"] = y
    # toss: a soft whoop from below
    n = ns(0.3); y = np.zeros(n)
    put(y, chirp(240, 520, 0.18, 0.14), 0, 1.0)
    S_["toss"] = y
    # fuse: a fizzing fuse
    n = ns(0.7); y = np.zeros(n)
    put(y, bp(nz(ns(0.6)), 3500, 9000) * env(ns(0.6), 0.02, 0.3) * 0.25, 0, 1.0)
    S_["fuse"] = y
    # bomb: a deep boom with a rumble tail
    n = ns(1.8); y = np.zeros(n)
    put(y, np.sin(2 * np.pi * np.cumsum(80 * (0.45 ** (tt(ns(0.9)) / 0.5))) / SR) * env(ns(0.9), 0.002, 0.45) * 0.9, 0, 1.0)
    put(y, lp(nz(ns(1.4)), 700) * env(ns(1.4), 0.002, 0.5) * 0.6, 0, 1.0)
    S_["bomb"] = y
    # frost: an icy shimmer
    n = ns(1.2); y = np.zeros(n)
    for i, m in enumerate((88, 91, 95, 100)): put(y, glassy(440.0 * 2 ** ((m - 69) / 12), 0.8, 0.3), i * 0.06, 0.2)
    put(y, chirp(2000, 600, 0.8, 0.08), 0, 1.0)
    S_["frost"] = y
    # frenzy: a basket bursting — a quick rising run
    n = ns(1.0); y = np.zeros(n)
    for i, m in enumerate((72, 76, 79, 84, 88)): put(y, i_marimba(m, 0.3), i * 0.05, 0.3)
    S_["frenzy"] = y
    # gold: the golden pumpkin clang
    n = ns(0.8); y = np.zeros(n)
    put(y, glassy(1046, 0.6, 0.3), 0, 0.45); put(y, glassy(1568, 0.5, 0.2), 0.01, 0.3); put(y, knock(60, 0.05, 0.3), 0, 1.0)
    S_["gold"] = y
    # combo: a short fanfare
    n = ns(1.0); y = np.zeros(n)
    for i, m in enumerate((72, 76, 79, 84)): put(y, mono(i_brass(m, 0.18, True, 3000.0)), i * 0.06, 0.25)
    put(y, k_taiko(70), 0, 0.4)
    S_["combo"] = y
    # clear: a bright fanfare
    n = ns(2.6); y = np.zeros(n)
    for i, m in enumerate((72, 76, 79, 84, 88)): put(y, i_marimba(m, 0.4), i * 0.08, 0.34)
    for m in (84, 88, 91, 96): put(y, i_bell(m, 1.3), 0.45, 0.13)
    S_["win"] = y
    # star: a ding
    n = ns(1.0); y = np.zeros(n)
    put(y, glassy(1568, 0.9, 0.35), 0, 0.5); put(y, glassy(2093, 0.7, 0.25), 0.02, 0.25)
    S_["star"] = y
    # world: a colour world complete — brass and bells
    n = ns(3.2); y = np.zeros(n)
    for i, m in enumerate((67, 72, 76, 79)): put(y, mono(i_trumpet(m, 0.16)), i * 0.12, 0.28)
    for m in (60, 64, 67, 72): put(y, mono(i_brass(m, 1.4, False, 3000.0)), 0.5, 0.12)
    for m in (84, 88, 91, 96): put(y, i_bell(m, 1.6), 0.6, 0.12)
    S_["world"] = y
    # lose: a falling marimba
    n = ns(1.3); y = np.zeros(n)
    for i, m in enumerate((76, 72, 69, 64)): put(y, i_marimba(m, 0.4), i * 0.16, 0.32)
    S_["lose"] = y
    # open: a rising swish and a chime
    n = ns(1.2); y = np.zeros(n)
    put(y, chirp(300, 1600, 0.4, 0.15), 0, 1.0)
    for i, m in enumerate((79, 84, 88)): put(y, i_celesta(m, 0.6), 0.2 + i * 0.07, 0.18)
    for i, m in enumerate((79, 84, 88, 91)): put(y, i_celesta(m, 0.6), 0.15 + i * 0.07, 0.18)
    S_["open"] = y
    for k_, y in S_.items():
        write_wav(f"sfx_harvest_{k_}", st2(fade(np.asarray(y, dtype=np.float64), 0.0005, 0.02)), peak=0.85)
        print("sfx", k_, flush=True)


if __name__ == "__main__":
    import time
    t0 = time.time()
    sfx()
    run_music()
    mf = os.path.join(OUT, "manifest_harvest.json")
    with open(mf, "w") as fh: json.dump(META, fh, indent=1)
    print("done in %.1fs" % (time.time() - t0))
