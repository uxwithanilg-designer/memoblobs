"""Bubble Siege sound pack — all new music for this game: a bubbly home theme and one track per world (twenty), built
on a POP groove (a bouncy kick, snappy claps, a shaker, tuned water-drop "plips" on the off-beats, a rubbery bass) with a
different lead each: marimba, kalimba, steel drum, toy piano, synth pluck, music box, glockenspiel, whistle, electric
piano and brass. Each world has its own key, tempo (112–146 bpm), chords and tune; the night, lava, storm and neon worlds
go darker. Effects: the shot (a soft whoomp), a bubble settling (a squeaky tap), pops (bright, rising with the size of
the pop), bubbles dropping (a falling cascade), a freed star, a bomb, a storm wave (a rumble and a swell), the swap, the
rainbow bubble, the blast, a danger warning, win, lose, open and a combo. All original, all synthesised.

usage: python scripts/gen_siege_audio.py <momo/tools> <out-wav-dir> [--mp3 <public/audio/arcade>] [names...]
  Files: music_siege_<key>_<action|calm>, sfx_siege_<name>.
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
    T_ = lambda k, root, mode: notes(tune(root, mode, sum(map(ord, k)) * 211 + 41))
    mar = lambda m, d: i_marimba(m, 0.35)
    kal = lambda m, d: i_kalimba(m, 0.45)
    steel = lambda m, d: i_steel(m, 0.4)
    toy = lambda m, d: i_toypiano(m, 0.4)
    pluck = lambda m, d: mono(i_synthpluck(m, 0.35))
    box = lambda m, d: i_musicbox(m, 0.55)
    glock = lambda m, d: i_glock(m, 0.45)
    whistle = lambda m, d: flute(m, d)
    piano = lambda m, d: i_epiano(m, min(d, 0.45))
    brass = lambda m, d: mono(i_brass(m, d, True, 2800.0))
    saw = lambda m, d: i_ssaw(m, min(d, 0.28), 5400.0)
    choir = lambda m, d: i_choir(m, d, 0.45)
    strings = lambda c: (lambda m, d: i_strings(m, d, 0.22, False, c))
    # name: (bpm, prog, hook, lead, stabs, bass, kit, lo, pad, second, arp)
    return {
        "sunny": (124, ["C", "G", "Am", "F"], T_("sunny", 84, "pent"), mar, stabs(pluck, (2, 6, 10, 14), 0.1), bass_pulse(950.0), kit_pop, 36, strings(3400.0), whistle, False),
        "ocean": (118, ["D", "Bm", "G", "A"], T_("ocean", 86, "mix"), steel, stabs(kal, (3, 7, 11, 15), 0.09), bass_pulse(880.0), kit_pop, 26, strings(3200.0), whistle, False),
        "candy": (132, ["F", "Dm", "Bb", "C"], T_("candy", 89, "maj"), toy, stabs(glock, (2, 6, 10, 14), 0.09), bass_pulse(1100.0), kit_pop, 29, choir, pluck, True),
        "jungle": (126, ["G", "Em", "C", "D"], T_("jungle", 79, "pent"), mar, stabs(kal, (2, 6, 10, 14), 0.1), bass_walk, kit_pop, 31, strings(3000.0), whistle, False),
        "night": (112, ["Cm", "Ab", "Eb", "Bb"], T_("night", 84, "min"), piano, stabs(pluck, (3, 7, 11, 15), 0.08), bass_sub, kit_dark, 24, choir, box, True),
        "desert": (122, ["Em", "F", "Em", "D"], T_("desert", 76, "dor"), whistle, stabs(mar, (3, 7, 11, 15), 0.09), bass_sub, kit_pop, 28, choir, kal, False),
        "frost": (116, ["Am", "F", "C", "G"], T_("frost", 81, "dor"), glock, stabs(box, (2, 6, 10, 14), 0.08), bass_pulse(800.0), kit_pop, 33, choir, whistle, True),
        "lava": (140, ["Dm", "Bb", "C", "A"], T_("lava", 74, "min"), saw, stabs(pluck, (2, 6, 10, 14), 0.08), bass_reese, kit_dark, 26, choir, brass, True),
        "garden": (120, ["C", "Am", "F", "G"], T_("garden", 84, "maj"), kal, stabs(mar, (3, 7, 11, 15), 0.09), bass_walk, kit_pop, 36, strings(3200.0), whistle, False),
        "galaxy": (118, ["Em", "C", "G", "D"], T_("galaxy", 88, "dor"), box, stabs(glock, (2, 6, 10, 14), 0.07), bass_sub, kit_dark, 28, choir, pluck, True),
        "berry": (130, ["A", "F#m", "D", "E"], T_("berry", 81, "pent"), pluck, stabs(toy, (2, 6, 10, 14), 0.09), bass_pulse(1050.0), kit_pop, 33, strings(3600.0), kal, True),
        "reef": (114, ["G", "C", "D", "G"], T_("reef", 79, "mix"), steel, stabs(mar, (2, 6, 10, 14), 0.1), bass_pulse(850.0), kit_pop, 31, None, whistle, False),
        "toy": (136, ["F", "C", "Dm", "Bb"], T_("toy", 89, "maj"), toy, stabs(box, (3, 7, 11, 15), 0.08), bass_pulse(1100.0), kit_pop, 29, None, glock, False),
        "cloud": (118, ["Bb", "F", "Gm", "Eb"], T_("cloud", 82, "lyd"), glock, stabs(piano, (2, 6, 10, 14), 0.07), bass_pulse(820.0), kit_pop, 34, choir, whistle, True),
        "neon": (146, ["Am", "F", "G", "Em"], T_("neon", 81, "dor"), saw, stabs(pluck, (2, 6, 10, 14), 0.08), bass_pulse(1200.0), kit_dark, 33, choir, glock, True),
        "autumn": (120, ["Am", "Dm", "G", "C"], T_("autumn", 81, "dor"), kal, stabs(piano, (2, 6, 10, 14), 0.09), bass_walk, kit_pop, 33, strings(2800.0), whistle, False),
        "sakura": (116, ["D", "Bm", "G", "A"], T_("sakura", 86, "pent"), box, stabs(kal, (2, 6, 10, 14), 0.08), bass_pulse(850.0), kit_pop, 26, strings(3400.0), whistle, True),
        "storm": (134, ["Em", "C", "D", "B"], T_("storm", 76, "min"), brass, stabs(saw, (2, 6, 10, 14), 0.07), bass_reese, kit_dark, 28, choir, pluck, True),
        "rainbow": (138, ["F", "Am", "Bb", "C"], T_("rainbow", 89, "maj"), pluck, stabs(glock, (3, 7, 11, 15), 0.09), bass_pulse(1150.0), kit_pop, 29, strings(3800.0), toy, True),
        "crown": (128, ["E", "C#m", "A", "B"], T_("crown", 88, "maj"), brass, stabs(mar, (2, 6, 10, 14), 0.09), bass_pulse(1000.0), kit_pop, 28, strings(3800.0), glock, True),
    }


def make_style(spec):
    bpm, prog, hook, lead, chords, bass, kit, lo, pad, second, arp = spec
    def fn(S, act): runner(S, prog, hook, lead, chords, bass, kit, lo, pad=pad, arp=arp, second=second)
    return fn


def st_title(S, act):
    # the home theme: a lazy bubbly groove, a kalimba hook and plips
    prog = ["C", "Am", "F", "G", "C", "Em", "F", "G"]
    hook = notes(tune(84, "pent", 5531))
    for bar, c in enumerate(prog):
        r = root(c, 36)
        for m in vc(c, 55): S.put("music", i_strings(m, S.st * 15, 0.45, False, 2600.0), S.T(bar, 0), 0.07, 0, 0.3)
        for st_, o in ((0, 0), (6, 12), (10, 0)): S.put("music", i_bass(r + o, S.st * 2, 700.0, 0.1, 0.5, 1.2), S.T(bar, st_), 0.2, 0, 0)
        S.kick(k_kick(130, 48, 0.03, 0.25, 0.3, 1.4, 0.45), bar, 0, 0.45)
        S.put("drums", k_clap(0.3, 0.1), S.T(bar, 8), 0.2, 0.05, 0.2)
        for st_, m in ((3, 84), (11, 88)): S.put("drums", plip(m), S.T(bar, st_), 0.09, 0.3, 0.2)
    S.seq("music", lambda m, d: i_kalimba(m, 0.5), hook, 0, 0.3, 0.12, 0.3, 0.2)


SPECS = board_styles()
for key, spec in SPECS.items():
    style(key, spec[0], 16, spec[0], 16, 1.3, 1.3, sc=(0.03, 0.0), bal_a=(0.0, 0.0, -1.0), bal_c=(0.0, 0.0, -1.0))(make_style(spec))
style("title", 100, 8, 100, 8, 1.6, 1.6, sc=(0.0, 0.0), bal_a=(0.0, 0.0, -1.0), bal_c=(-2.0, 0.0, -2.0))(st_title)


def run_music():
    for key, spec in STYLES.items():
        act = key != "title"
        v = "action" if act else "calm"
        if ONLY and not ({key, f"{key}_{v}", "music"} & ONLY): continue
        bpm, bars, rt, sc, sw, dl, bal = spec["a" if act else "c"]
        S = Song(f"siege_{key}_{v}", bpm, bars, rt, sw)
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

    # shoot: a soft whoomp with air
    n = ns(0.4); y = np.zeros(n)
    put(y, chirp(320, 140, 0.18, 0.45), 0, 1.0); put(y, bp(nz(ns(0.15)), 800, 5000) * env(ns(0.15), 0.005, 0.05) * 0.25, 0, 1.0)
    S_["shoot"] = y
    # place: a squeaky settle
    n = ns(0.25); y = np.zeros(n)
    put(y, bubble(600, 0.05, 0.35), 0, 1.0); put(y, thump(260, 0.06, 0.25), 0, 1.0)
    S_["place"] = y
    # pop: three quick bright pops
    n = ns(0.6); y = np.zeros(n)
    for i, f in enumerate((700, 880, 1050)): put(y, bubble(f, 0.06, 0.45), i * 0.045, 1.0)
    put(y, glassy(hz(96), 0.3, 0.06), 0.02, 0.1)
    S_["pop"] = y
    # drop: a falling cascade of plinks
    n = ns(1.1); y = np.zeros(n)
    for i in range(8): put(y, glassy(hz(96 - i * 2), 0.3, 0.07), i * 0.06, 0.13)
    put(y, chirp(900, 300, 0.6, 0.1), 0, 1.0)
    S_["drop"] = y
    # star: a sparkle run
    n = ns(1.2); y = np.zeros(n)
    for i, m in enumerate((88, 91, 95, 98, 100, 103)): put(y, glassy(hz(m), 0.6, 0.22), i * 0.04, 0.2)
    S_["star"] = y
    # bomb: a punchy boom
    n = ns(1.2); y = np.zeros(n)
    put(y, thump(70, 0.6, 0.9), 0, 1.0); put(y, lp(nz(ns(0.7)), 1800) * env(ns(0.7), 0.002, 0.25) * 0.55, 0, 1.0)
    S_["bomb"] = y
    # wave: a rumble and a rising swell (the storm closes in)
    n = ns(1.4); y = np.zeros(n)
    put(y, lp(nz(ns(1.1)), 400) * env(ns(1.1), 0.25, 0.4) * 0.5, 0, 1.0); put(y, chirp(180, 520, 0.8, 0.2), 0.1, 1.0)
    for i in range(5): put(y, bubble(300 + i * 60, 0.08, 0.2), 0.45 + i * 0.07, 1.0)
    S_["wave"] = y
    # swap: a quick double flip
    n = ns(0.3); y = np.zeros(n)
    put(y, chirp(500, 900, 0.07, 0.25), 0, 1.0); put(y, chirp(900, 600, 0.07, 0.2), 0.08, 1.0)
    S_["swap"] = y
    # rainbow: a shimmering rising arp
    n = ns(1.3); y = np.zeros(n)
    for i, m in enumerate((72, 76, 79, 84, 88, 91, 96)): put(y, glassy(hz(m), 0.5, 0.2), i * 0.05, 0.16)
    S_["rainbow"] = y
    # blast: a heavy charged boom
    n = ns(1.4); y = np.zeros(n)
    put(y, chirp(200, 1200, 0.25, 0.2), 0, 1.0); put(y, thump(60, 0.8, 0.95), 0.22, 1.0); put(y, lp(nz(ns(0.9)), 2200) * env(ns(0.9), 0.002, 0.3) * 0.5, 0.22, 1.0)
    S_["blast"] = y
    # warn: a soft double alarm blip
    n = ns(0.6); y = np.zeros(n)
    for i in range(2): put(y, glassy(hz(81), 0.2, 0.06, 0.4), i * 0.18, 0.22)
    S_["warn"] = y
    # win: a bright fanfare with pops
    n = ns(2.4); y = np.zeros(n)
    for i, m in enumerate((72, 76, 79, 84, 88)): put(y, i_marimba(m, 0.4), i * 0.08, 0.32)
    for m in (84, 88, 91, 96): put(y, i_bell(m, 1.3), 0.45, 0.12)
    for i in range(6): put(y, bubble(500 + i * 120, 0.06, 0.25), 0.1 + i * 0.05, 1.0)
    S_["win"] = y
    # lose: a deflating slide
    n = ns(1.5); y = np.zeros(n)
    put(y, chirp(600, 120, 1.0, 0.35), 0, 1.0)
    for i, m in enumerate((76, 72, 69, 64)): put(y, i_marimba(m, 0.4), 0.2 + i * 0.16, 0.25)
    S_["lose"] = y
    # open: a rising chime
    n = ns(1.2); y = np.zeros(n)
    put(y, chirp(300, 1500, 0.4, 0.12), 0, 1.0)
    for i, m in enumerate((79, 84, 88, 91)): put(y, i_celesta(m, 0.6), 0.15 + i * 0.07, 0.17)
    S_["open"] = y
    # combo: a quick rising run of pops
    n = ns(0.9); y = np.zeros(n)
    for i, f in enumerate((600, 760, 920, 1100, 1300)): put(y, bubble(f, 0.05, 0.3), i * 0.04, 1.0)
    S_["combo"] = y
    for k_, y in S_.items():
        write_wav(f"sfx_siege_{k_}", st2(fade(np.asarray(y, dtype=np.float64), 0.0005, 0.02)), peak=0.85)
        print("sfx", k_, flush=True)


if __name__ == "__main__":
    import time
    t0 = time.time()
    sfx()
    run_music()
    mf = os.path.join(OUT, "manifest_siege.json")
    with open(mf, "w") as fh: json.dump(META, fh, indent=1)
    print("done in %.1fs" % (time.time() - t0))
