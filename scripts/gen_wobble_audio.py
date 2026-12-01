"""Wobble Wheels sound pack — all new music for this game: a sunny garage theme and one driving track per world
(twenty), built on road-trip grooves (a punchy rock beat, a galloping country beat, a chip-tune beat, a swing beat and a
four-on-the-floor) with a driving bass and a different lead each: super-saw, brass, whistle, steel drum, electric piano,
synth pluck, glockenspiel, acid, marimba, toy piano and kalimba. Each world has its own key, tempo (118-160 bpm), chords
and tune. Effects: a springy jelly landing, a bounce-pad boing, a boost whoosh, a jelly splat crash, a coin pling, a
checkpoint chime, the finish fanfare, the respawn pop, win, star, world complete, open, buying a car and the engine-rev
"go". All original, all synthesised.

usage: python scripts/gen_wobble_audio.py <momo/tools> <out-wav-dir> [--mp3 <public/audio/arcade>] [names...]
  Files: music_wobble_<key>_<action|calm>, sfx_wobble_<name>.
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
          "mix": [0, 2, 4, 5, 7, 9, 10], "pent": [0, 2, 4, 7, 9], "mpent": [0, 3, 5, 7, 10]}


def tune(root, mode, seed):
    """a 32-note bouncy hook: a motif, its answer, the motif with a twist, a cadence home"""
    sc, r = SCALES[mode], random.Random(seed)
    deg = lambda d: root + 12 * (d // len(sc)) + sc[d % len(sc)]
    walk, d = [], r.choice([0, 2, 4])
    for _ in range(8):
        walk.append(d); d = max(-1, min(10, d + r.choice([-3, -1, 1, 2, 2, 3])))
    a = walk
    b = [x + 1 for x in walk[:4]] + [walk[3] + 2, walk[2] + 3, walk[1] + 2, walk[0] + 4]
    a2 = walk[:6] + [walk[6] + 2, walk[0]]
    c = [walk[0] + 5, walk[0] + 4, walk[0] + 2, walk[0] + 3, walk[0] + 1, walk[0], walk[0] - 1, walk[0]]
    return [deg(x) for x in a + b + a2 + c]


def plip(m):
    """a tuned water-drop: a quick upward sine sweep"""
    f = 440.0 * 2 ** ((m - 69) / 12); n_ = ns(0.12); t_ = tt(n_)
    return np.sin(2 * np.pi * np.cumsum(f * (1 + 1.2 * np.minimum(1, t_ / 0.05))) / SR) * env(n_, 0.001, 0.04)


def kit_pop(S, bar):
    """the pop kit: a bouncy kick, snappy claps on 2 and 4, a shaker, water-drop plips on the off-beats"""
    for st_ in (0, 6, 8) if bar % 2 else (0, 8, 11):
        S.kick(k_kick(140, 48, 0.025, 0.24, 0.45, 1.6, 0.42), bar, st_, 0.58 if st_ in (0, 8) else 0.42)
    for st_ in (4, 12): S.put("drums", k_clap(0.28, 0.08, 1200.0, 7500.0), S.T(bar, st_), 0.32, 0.05, 0.18)
    for st_ in range(0, 16, 2): S.put("drums", k_shaker(), S.T(bar, st_ + 1), 0.09, -0.35 if st_ % 4 else 0.35)
    for st_, m in ((3, 84), (7, 88), (11, 81), (15, 91)):
        if (bar + st_) % 3: S.put("drums", plip(m), S.T(bar, st_), 0.1, 0.4 if st_ % 8 == 3 else -0.4, 0.15)


def kit_dark(S, bar):
    """the dark kit: half-time, a deep kick, a clap, plips further apart"""
    S.kick(k_kick(110, 42, 0.03, 0.35, 0.3, 1.4, 0.6), bar, 0, 0.62)
    if bar % 2: S.kick(k_kick(110, 42, 0.03, 0.35, 0.3, 1.4, 0.6), bar, 10, 0.45)
    S.put("drums", k_clap(0.3, 0.1, 1000.0, 6500.0), S.T(bar, 8), 0.3, 0.0, 0.25)
    for st_ in range(0, 16, 4): S.put("drums", k_shaker(), S.T(bar, st_ + 2), 0.08, 0.3)
    S.put("drums", plip(79 + (bar % 4) * 2), S.T(bar, 14), 0.1, -0.3, 0.2)


def board_styles():
    T_ = lambda k, root, mode: notes(tune(root, mode, sum(map(ord, k)) * 307 + 53))
    saw = lambda m, d: i_ssaw(m, min(d, 0.3), 5600.0)
    brass = lambda m, d: mono(i_brass(m, d, True, 2900.0))
    whistle = lambda m, d: flute(m, d)
    steel = lambda m, d: i_steel(m, 0.4)
    piano = lambda m, d: i_epiano(m, min(d, 0.45))
    pluck = lambda m, d: mono(i_synthpluck(m, 0.35))
    glock = lambda m, d: i_glock(m, 0.45)
    acid = lambda m, d: i_acid(m, min(d, 0.22))
    mar = lambda m, d: i_marimba(m, 0.35)
    toy = lambda m, d: i_toypiano(m, 0.4)
    kal = lambda m, d: i_kalimba(m, 0.45)
    choir = lambda m, d: i_choir(m, d, 0.45)
    strings = lambda c: (lambda m, d: i_strings(m, d, 0.22, False, c))
    rock = lambda S, bar: kit_rock(S, bar)
    # name: (bpm, prog, hook, lead, stabs, bass, kit, lo, pad, second, arp)
    return {
        "meadow": (132, ["G", "D", "Em", "C"], T_("meadow", 79, "pent"), whistle, stabs(pluck, (2, 6, 10, 14), 0.1), bass_walk, kit_gallop, 31, strings(3200.0), mar, False),
        "desert": (126, ["Em", "D", "C", "B"], T_("desert", 76, "dor"), brass, stabs(mar, (3, 7, 11, 15), 0.1), bass_pulse(900.0), kit_gallop, 28, choir, whistle, False),
        "snow": (124, ["D", "A", "Bm", "G"], T_("snow", 86, "maj"), glock, stabs(toy, (2, 6, 10, 14), 0.09), bass_pulse(850.0), rock, 26, choir, whistle, True),
        "candy": (140, ["F", "Dm", "Bb", "C"], T_("candy", 89, "maj"), toy, stabs(glock, (2, 6, 10, 14), 0.09), bass_chip, kit_chip, 29, None, pluck, True),
        "forest": (128, ["Am", "G", "F", "E"], T_("forest", 81, "dor"), whistle, stabs(kal, (2, 6, 10, 14), 0.1), bass_walk, kit_gallop, 33, strings(3000.0), brass, False),
        "city": (150, ["Am", "F", "C", "G"], T_("city", 81, "min"), saw, stabs(pluck, (2, 6, 10, 14), 0.08), bass_reese, kit_edm, 33, choir, acid, True),
        "beach": (120, ["C", "F", "G", "C"], T_("beach", 84, "mix"), steel, stabs(mar, (2, 6, 10, 14), 0.1), bass_walk, kit_swing, 36, None, whistle, False),
        "moon": (118, ["Em", "C", "G", "D"], T_("moon", 88, "dor"), pluck, stabs(glock, (3, 7, 11, 15), 0.07), bass_sub, kit_edm, 28, choir, saw, True),
        "lava": (156, ["Dm", "Bb", "C", "A"], T_("lava", 74, "min"), saw, stabs(acid, (2, 6, 10, 14), 0.08), bass_reese, rock, 26, choir, brass, True),
        "sky": (130, ["Bb", "F", "Gm", "Eb"], T_("sky", 82, "lyd"), glock, stabs(piano, (2, 6, 10, 14), 0.07), bass_pulse(850.0), kit_edm, 34, choir, whistle, True),
        "autumn": (128, ["A", "E", "F#m", "D"], T_("autumn", 81, "pent"), whistle, stabs(mar, (2, 6, 10, 14), 0.1), bass_walk, kit_gallop, 33, strings(2800.0), kal, False),
        "ice": (122, ["Am", "F", "C", "G"], T_("ice", 81, "dor"), glock, stabs(toy, (3, 7, 11, 15), 0.08), bass_pulse(800.0), rock, 33, choir, whistle, True),
        "jungle": (134, ["G", "Em", "C", "D"], T_("jungle", 79, "pent"), mar, stabs(kal, (2, 6, 10, 14), 0.1), bass_walk, kit_gallop, 31, strings(3000.0), steel, False),
        "toy": (144, ["C", "Am", "F", "G"], T_("toy", 84, "maj"), toy, stabs(pluck, (2, 6, 10, 14), 0.09), bass_chip, kit_chip, 36, None, glock, True),
        "night": (120, ["Cm", "Ab", "Eb", "Bb"], T_("night", 84, "min"), piano, stabs(pluck, (3, 7, 11, 15), 0.08), bass_sub, kit_swing, 24, choir, saw, True),
        "canyon": (138, ["Em", "G", "D", "A"], T_("canyon", 76, "mix"), brass, stabs(saw, (2, 6, 10, 14), 0.07), bass_pulse(1000.0), rock, 28, choir, whistle, False),
        "crystal": (126, ["Am", "Em", "F", "G"], T_("crystal", 81, "min"), glock, stabs(saw, (2, 6, 10, 14), 0.07), bass_sub, kit_edm, 33, choir, pluck, True),
        "farm": (136, ["D", "G", "A", "D"], T_("farm", 86, "maj"), whistle, stabs(mar, (2, 6, 10, 14), 0.1), bass_walk, kit_gallop, 26, None, toy, False),
        "volcano": (160, ["Em", "C", "D", "B"], T_("volcano", 76, "min"), saw, stabs(acid, (2, 6, 10, 14), 0.08), bass_reese, rock, 28, choir, brass, True),
        "rainbow": (142, ["F", "Am", "Bb", "C"], T_("rainbow", 89, "maj"), pluck, stabs(glock, (3, 7, 11, 15), 0.09), bass_pulse(1150.0), kit_edm, 29, strings(3800.0), toy, True),
    }


def make_style(spec):
    bpm, prog, hook, lead, chords, bass, kit, lo, pad, second, arp = spec
    def fn(S, act): runner(S, prog, hook, lead, chords, bass, kit, lo, pad=pad, arp=arp, second=second)
    return fn


def st_title(S, act):
    # the garage theme: a laid-back shuffle, a whistle tune over a walking bass
    prog = ["G", "Em", "C", "D", "G", "Em", "Am", "D"]
    hook = notes(tune(79, "pent", 6613))
    for bar, c in enumerate(prog):
        r = root(c, 31)
        for m in vc(c, 55): S.put("music", i_strings(m, S.st * 15, 0.4, False, 2600.0), S.T(bar, 0), 0.06, 0, 0.3)
        for st_, o in ((0, 0), (4, 7), (8, 12), (12, 7)): S.put("music", i_bass(r + o, S.st * 3, 700.0, 0.1, 0.5, 1.2), S.T(bar, st_), 0.2, 0, 0)
        S.kick(k_kick(110, 46, 0.03, 0.25, 0.3, 1.4, 0.45), bar, 0, 0.45); S.kick(k_kick(110, 46, 0.03, 0.25, 0.3, 1.4, 0.45), bar, 8, 0.38)
        S.put("drums", k_clap(0.3, 0.1), S.T(bar, 4), 0.16, 0.05, 0.2); S.put("drums", k_clap(0.3, 0.1), S.T(bar, 12), 0.16, 0.05, 0.2)
    S.seq("music", lambda m, d: flute(m, d), hook, 0, 0.28, 0.12, 0.3, 0.2)


SPECS = board_styles()
for key, spec in SPECS.items():
    style(key, spec[0], 16, spec[0], 16, 1.3, 1.3, sc=(0.03, 0.0), bal_a=(0.0, 0.0, -1.0), bal_c=(0.0, 0.0, -1.0))(make_style(spec))
style("title", 104, 8, 104, 8, 1.6, 1.6, sc=(0.0, 0.0), bal_a=(0.0, 0.0, -1.0), bal_c=(-2.0, 0.0, -2.0))(st_title)


def run_music():
    for key, spec in STYLES.items():
        act = key != "title"
        v = "action" if act else "calm"
        if ONLY and not ({key, f"{key}_{v}", "music"} & ONLY): continue
        bpm, bars, rt, sc, sw, dl, bal = spec["a" if act else "c"]
        S = Song(f"wobble_{key}_{v}", bpm, bars, rt, sw)
        spec["fn"](S, act)
        S.render(-17.0 if act else -17.5, sc, None, 0.55, dl, tag=v, bal=bal)
        print("music", key, round(bars * 4 * 60 / bpm, 6), flush=True)


def sfx():
    if ONLY and "sfx" not in ONLY: return
    S_ = {}
    hz = lambda m: 440.0 * 2 ** ((m - 69) / 12)

    def glassy(f, d, dec, bright=1.0):
        m = ns(d); t = tt(m)
        w = np.sin(2 * np.pi * f * t) + 0.45 * bright * np.sin(2 * np.pi * 2.76 * f * t) * np.exp(-t / 0.05) + 0.25 * np.sin(2 * np.pi * 5.4 * f * t) * np.exp(-t / 0.02)
        return w * env(m, 0.001, dec)

    def chirp(f0, f1, d, g):
        n_ = ns(d); t_ = tt(n_)
        return np.sin(2 * np.pi * np.cumsum(f0 * ((f1 / f0) ** (t_ / d))) / SR) * env(n_, 0.003, d * 0.4) * g

    def thump(f=90.0, d=0.3, g=0.7):
        n_ = ns(d + 0.1); t_ = tt(n_)
        return np.sin(2 * np.pi * np.cumsum(f * (0.5 ** (t_ / 0.08))) / SR) * env(n_, 0.001, d * 0.35) * g + lp(nz(n_), 1200) * env(n_, 0.001, 0.02) * g * 0.5

    def bubble(f, d=0.09, g=0.5):
        # the classic bubble pop: a fast rising sine
        n_ = ns(d + 0.06); t_ = tt(n_)
        return np.sin(2 * np.pi * np.cumsum(f * (1 + 2.2 * np.minimum(1, t_ / d))) / SR) * env(n_, 0.0008, d * 0.5) * g

    # land: a springy jelly landing (a soft thump and a wobble)
    n = ns(0.5); y = np.zeros(n)
    put(y, thump(110, 0.15, 0.6), 0, 1.0); put(y, chirp(320, 200, 0.18, 0.18), 0.03, 1.0); put(y, chirp(200, 280, 0.12, 0.1), 0.15, 1.0)
    S_["land"] = y
    # bounce: a big boing
    n = ns(0.8); y = np.zeros(n)
    n2 = ns(0.6); t2 = tt(n2)
    put(y, np.sin(2 * np.pi * np.cumsum(150 * (1 + 2.5 * np.minimum(1, t2 / 0.3)) * (1 + 0.06 * np.sin(2 * np.pi * 14 * t2))) / SR) * env(n2, 0.002, 0.25) * 0.45, 0, 1.0)
    S_["bounce"] = y
    # boost: a rising whoosh
    n = ns(0.9); y = np.zeros(n)
    put(y, bp(nz(ns(0.6)), 600, 7000) * env(ns(0.6), 0.05, 0.25) * 0.4, 0, 1.0); put(y, chirp(200, 900, 0.5, 0.2), 0, 1.0)
    S_["boost"] = y
    # crash: a jelly splat and a little cartoon thud
    n = ns(1.0); y = np.zeros(n)
    put(y, lp(nz(ns(0.4)), 1400) * env(ns(0.4), 0.002, 0.12) * 0.7, 0, 1.0); put(y, thump(80, 0.3, 0.7), 0, 1.0); put(y, chirp(700, 150, 0.4, 0.15), 0.05, 1.0)
    S_["crash"] = y
    # coin: a bright pling
    n = ns(0.5); y = np.zeros(n)
    put(y, glassy(hz(93), 0.35, 0.1), 0, 0.3); put(y, glassy(hz(100), 0.4, 0.16), 0.05, 0.3)
    S_["coin"] = y
    # checkpoint: a happy chime
    n = ns(1.0); y = np.zeros(n)
    for i, m in enumerate((79, 84, 88)): put(y, i_celesta(m, 0.5), i * 0.07, 0.25)
    S_["checkpoint"] = y
    # finish: a fanfare
    n = ns(2.0); y = np.zeros(n)
    for i, m in enumerate((67, 72, 76, 79)): put(y, mono(i_trumpet(m, 0.16)), i * 0.1, 0.28)
    for m in (84, 88, 91): put(y, i_bell(m, 1.2), 0.42, 0.12)
    S_["finish"] = y
    # respawn: a pop back in
    n = ns(0.5); y = np.zeros(n)
    put(y, chirp(300, 900, 0.12, 0.3), 0, 1.0); put(y, glassy(hz(84), 0.3, 0.08), 0.08, 0.2)
    S_["respawn"] = y
    # win: a bright fanfare
    n = ns(2.4); y = np.zeros(n)
    for i, m in enumerate((72, 76, 79, 84, 88)): put(y, i_marimba(m, 0.4), i * 0.08, 0.32)
    for m in (84, 88, 91, 96): put(y, i_bell(m, 1.3), 0.45, 0.12)
    S_["win"] = y
    # star: a ding
    n = ns(1.0); y = np.zeros(n)
    put(y, glassy(1568, 0.9, 0.35), 0, 0.5); put(y, glassy(2093, 0.7, 0.25), 0.02, 0.25)
    S_["star"] = y
    # world: a world complete
    n = ns(3.2); y = np.zeros(n)
    for i, m in enumerate((67, 72, 76, 79)): put(y, mono(i_trumpet(m, 0.16)), i * 0.12, 0.28)
    for m in (60, 64, 67, 72): put(y, mono(i_brass(m, 1.4, False, 3000.0)), 0.5, 0.12)
    for m in (84, 88, 91, 96): put(y, i_bell(m, 1.6), 0.6, 0.12)
    S_["world"] = y
    # open: a rising chime
    n = ns(1.2); y = np.zeros(n)
    put(y, chirp(300, 1500, 0.4, 0.12), 0, 1.0)
    for i, m in enumerate((79, 84, 88, 91)): put(y, i_celesta(m, 0.6), 0.15 + i * 0.07, 0.17)
    S_["open"] = y
    # buy: a cash register and a horn beep
    n = ns(1.0); y = np.zeros(n)
    put(y, glassy(2093, 0.6, 0.25), 0, 0.3); put(y, glassy(2637, 0.5, 0.2), 0.06, 0.25)
    m2 = ns(0.25); t2 = tt(m2); put(y, (np.sign(np.sin(2 * np.pi * 440 * t2)) * 0.5 + np.sign(np.sin(2 * np.pi * 554 * t2)) * 0.5) * env(m2, 0.005, 0.1) * 0.12, 0.25, 1.0)
    S_["buy"] = y
    # go: a little engine rev
    n = ns(1.2); y = np.zeros(n)
    m2 = ns(0.9); t2 = tt(m2); f = 60 * (1 + 1.8 * np.minimum(1, t2 / 0.5) - 0.6 * np.maximum(0, (t2 - 0.5) / 0.4))
    eng = np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * 0.5 + np.sin(2 * np.pi * np.cumsum(f * 2) / SR) * 0.5
    put(y, lp(eng, 1800) * env(m2, 0.02, 0.4) * 0.35, 0, 1.0)
    S_["go"] = y
    for k_, y in S_.items():
        write_wav(f"sfx_wobble_{k_}", st2(fade(np.asarray(y, dtype=np.float64), 0.0005, 0.02)), peak=0.85)
        print("sfx", k_, flush=True)


if __name__ == "__main__":
    import time
    t0 = time.time()
    sfx()
    run_music()
    mf = os.path.join(OUT, "manifest_wobble.json")
    with open(mf, "w") as fh: json.dump(META, fh, indent=1)
    print("done in %.1fs" % (time.time() - t0))
