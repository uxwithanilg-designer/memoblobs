"""Chop Hop sound pack — all new music for this game: a bouncy funk-pop home theme and one track per world (twenty),
built on a BOUNCE groove (punchy kick, big claps, off-beat open hats, tambourine, a syncopated synth or slap bass) with
a different lead each: synth pluck, kalimba, toy piano, steel drum, marimba, glockenspiel, whistle, electric piano,
super-saw and acid. Each world has its own key, tempo (112–150 bpm), chords and tune; night worlds go darker (minor
keys, sub bass). Effects: the knife flip (a whoosh with a spin), an air hop, a juicy slice (a crisp cut and a squelch),
the knife sticking (a wooden thunk), a handle bounce (a metal clank), a crystal spike hit (a shatter and a stab), a fall
(a falling whistle), the finish line, a multiplier pad (bells — pitched up for bigger pads), cash (a register ching),
win, lose, star, world complete, stage open and a knife bought. All original, all synthesised.

usage: python scripts/gen_chop_audio.py <momo/tools> <out-wav-dir> [--mp3 <public/audio/arcade>] [names...]
  Files: music_chop_<key>_<action|calm>, sfx_chop_<name>.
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
    """a 32-note bouncy hook: short motif, its answer up a step, the motif with a twist, a cadence home"""
    sc, r = SCALES[mode], random.Random(seed)
    deg = lambda d: root + 12 * (d // len(sc)) + sc[d % len(sc)]
    walk, d = [], r.choice([0, 2, 4])
    for _ in range(8):
        walk.append(d); d = max(-1, min(9, d + r.choice([-3, -1, 1, 2, 2, 4])))
    a = walk
    b = [x + 1 for x in walk[:4]] + [walk[3] + 2, walk[2] + 3, walk[1] + 2, walk[0] + 4]
    a2 = walk[:6] + [walk[6] + 2, walk[0]]
    c = [walk[0] + 5, walk[0] + 4, walk[0] + 2, walk[0] + 3, walk[0] + 1, walk[0], walk[0] - 1, walk[0]]
    return [deg(x) for x in a + b + a2 + c]


def kit_bounce(S, bar):
    """the bounce kit: a punchy kick with a push, big claps on 2 and 4, off-beat open hats, 16th closed hats, tambourine"""
    for st_ in (0, 7, 10) if bar % 2 else (0, 6, 8, 11):
        S.kick(k_kick(150, 50, 0.025, 0.22, 0.55, 1.8, 0.42), bar, st_, 0.62 if st_ in (0, 8) else 0.45)
    for st_ in (4, 12): S.put("drums", k_clap(0.32, 0.1), S.T(bar, st_), 0.36, 0.08, 0.16)
    for st_ in (2, 6, 10, 14): S.put("drums", k_hat(True, 0.09), S.T(bar, st_), 0.13, 0.3)
    for st_ in range(0, 16):
        if st_ % 2: S.put("drums", k_hat(False), S.T(bar, st_), 0.07, -0.3)
    if bar % 4 == 3:
        for st_ in (13, 14, 15): S.put("drums", k_clap(0.2, 0.06), S.T(bar, st_), 0.18, 0.1, 0.1)
    S.put("drums", k_tamb(), S.T(bar, 12), 0.12, 0.45)


def kit_night(S, bar):
    """the night kit: half-time, a deep kick and snaps"""
    S.kick(k_kick(120, 44, 0.03, 0.3, 0.3, 1.6, 0.55), bar, 0, 0.66)
    if bar % 2: S.kick(k_kick(120, 44, 0.03, 0.3, 0.3, 1.6, 0.55), bar, 10, 0.5)
    S.put("drums", k_snare(210, 0.4, 0.12, 1.2, 0.4, 0.6, 1.4), S.T(bar, 8), 0.34, 0.05, 0.22)
    for st_ in range(0, 16, 2): S.put("drums", k_hat(False), S.T(bar, st_ + 1), 0.08, 0.3 if st_ % 4 else -0.3)
    S.put("drums", k_rim(), S.T(bar, 14), 0.14, -0.2, 0.1)


def bass_bounce(cut=1100.0):
    """a syncopated octave-jumping bass"""
    def fn(S, bar, r):
        for st_, o, d in ((0, 0, 2), (3, 12, 1), (6, 0, 2), (10, 0, 1), (11, 12, 1), (14, 7, 2)):
            S.put("music", i_bass(r + o, S.st * d, cut, 0.08, 0.5, 1.4), S.T(bar, st_), 0.26, 0, 0)
    return fn


def board_styles():
    T_ = lambda k, root, mode: notes(tune(root, mode, sum(map(ord, k)) * 131 + 17))
    pluck = lambda m, d: mono(i_synthpluck(m, 0.35))
    kal = lambda m, d: i_kalimba(m, 0.45)
    toy = lambda m, d: i_toypiano(m, 0.4)
    steel = lambda m, d: i_steel(m, 0.4)
    mar = lambda m, d: i_marimba(m, 0.35)
    glock = lambda m, d: i_glock(m, 0.4)
    piano = lambda m, d: i_epiano(m, min(d, 0.45))
    saw = lambda m, d: i_ssaw(m, min(d, 0.28), 5600.0)
    acid = lambda m, d: i_acid(m, min(d, 0.22))
    whistle = lambda m, d: flute(m, d)
    strings = lambda c: (lambda m, d: i_strings(m, d, 0.22, False, c))
    # name: (bpm, prog, hook, lead, stabs, bass, kit, lo, pad, second)
    W = {
        "meadow": (124, ["C", "G", "Am", "F"], T_("meadow", 84, "pent"), pluck, stabs(mar, (2, 6, 10, 14), 0.12), bass_bounce(1000.0), kit_bounce, 36, strings(3400.0), whistle),
        "candy": (132, ["F", "Dm", "Bb", "C"], T_("candy", 89, "maj"), toy, stabs(glock, (3, 7, 11, 15), 0.1), bass_bounce(1200.0), kit_bounce, 29, strings(3600.0), pluck),
        "veggie": (118, ["G", "Em", "C", "D"], T_("veggie", 79, "pent"), mar, stabs(pluck, (2, 6, 10, 14), 0.1), bass_walk, kit_bounce, 31, strings(3000.0), kal),
        "beach": (112, ["D", "G", "A", "D"], T_("beach", 86, "mix"), steel, stabs(mar, (2, 6, 10, 14), 0.12), bass_bounce(900.0), kit_bounce, 38, strings(3200.0), whistle),
        "snow": (120, ["Em", "C", "G", "D"], T_("snow", 88, "dor"), glock, stabs(toy, (3, 7, 11, 15), 0.1), bass_pulse(800.0), kit_bounce, 28, lambda m, d: i_choir(m, d, 0.45), kal),
        "burger": (128, ["Bb", "Gm", "Eb", "F"], T_("burger", 82, "mix"), piano, stabs(lambda m, d: mono(i_brass(m, d, True, 2800.0)), (4, 12), 0.12), bass_bounce(1100.0), kit_bounce, 34, None, saw),
        "autumn": (116, ["Am", "Dm", "G", "C"], T_("autumn", 81, "dor"), kal, stabs(piano, (2, 6, 10, 14), 0.1), bass_walk, kit_bounce, 33, strings(2800.0), whistle),
        "sushi": (122, ["Dm", "Bb", "F", "C"], T_("sushi", 86, "mpent"), lambda m, d: mono(i_pluck(m, 0.3, 5600.0, 420.0, 0.04, 0.3)), stabs(kal, (2, 6, 10, 14), 0.1), bass_pulse(900.0), kit_bounce, 26, strings(3200.0), whistle),
        "desert": (126, ["Em", "F", "Em", "D"], T_("desert", 76, "dor"), acid, stabs(mar, (3, 7, 11, 15), 0.1), bass_sub, kit_bounce, 28, lambda m, d: i_choir(m, d, 0.5), whistle),
        "night": (110, ["Cm", "Ab", "Eb", "Bb"], T_("night", 84, "min"), piano, stabs(pluck, (3, 7, 11, 15), 0.08), bass_sub, kit_night, 24, lambda m, d: i_choir(m, d, 0.55), glock),
        "berry": (134, ["A", "F#m", "D", "E"], T_("berry", 81, "pent"), pluck, stabs(toy, (2, 6, 10, 14), 0.1), bass_bounce(1150.0), kit_bounce, 33, strings(3600.0), kal),
        "mushroom": (120, ["F", "C", "Dm", "Bb"], T_("mushroom", 77, "lyd"), kal, stabs(glock, (3, 7, 11, 15), 0.1), bass_walk, kit_bounce, 29, strings(3000.0), toy),
        "bakery": (126, ["C", "Am", "Dm", "G"], T_("bakery", 84, "maj"), piano, stabs(mar, (2, 6, 10, 14), 0.1), bass_walk, kit_bounce, 36, strings(3200.0), whistle),
        "tropic": (118, ["G", "C", "D", "G"], T_("tropic", 79, "mix"), steel, stabs(kal, (3, 7, 11, 15), 0.11), bass_bounce(950.0), kit_bounce, 31, None, mar),
        "crystal": (128, ["Am", "F", "C", "G"], T_("crystal", 81, "min"), glock, stabs(saw, (2, 6, 10, 14), 0.08), bass_sub, kit_night, 33, lambda m, d: i_choir(m, d, 0.5), pluck),
        "sakura": (114, ["D", "Bm", "G", "A"], T_("sakura", 86, "pent"), kal, stabs(lambda m, d: mono(i_pluck(m, 0.3, 5200.0, 420.0, 0.04, 0.3)), (2, 6, 10, 14), 0.1), bass_pulse(850.0), kit_bounce, 26, strings(3400.0), whistle),
        "volcano": (140, ["Em", "C", "D", "B"], T_("volcano", 76, "min"), saw, stabs(acid, (2, 6, 10, 14), 0.08), bass_reese, kit_bounce, 28, lambda m, d: i_choir(m, d, 0.55), lambda m, d: mono(i_brass(m, d, True, 2600.0))),
        "rainbow": (138, ["F", "Am", "Bb", "C"], T_("rainbow", 89, "maj"), saw, stabs(toy, (3, 7, 11, 15), 0.1), bass_bounce(1250.0), kit_bounce, 29, strings(3800.0), glock),
        "cloud": (116, ["Bb", "F", "Gm", "Eb"], T_("cloud", 82, "lyd"), toy, stabs(glock, (2, 6, 10, 14), 0.09), bass_pulse(800.0), kit_bounce, 34, lambda m, d: i_choir(m, d, 0.45), whistle),
        "vault": (150, ["E", "C#m", "A", "B"], T_("vault", 88, "maj"), lambda m, d: mono(i_brass(m, d, True, 3200.0)), stabs(saw, (2, 6, 10, 14), 0.09), bass_bounce(1200.0), kit_bounce, 28, strings(3800.0), piano),
    }
    return W


def make_style(spec):
    bpm, prog, hook, lead, chords, bass, kit, lo, pad, second = spec
    def fn(S, act): runner(S, prog, hook, lead, chords, bass, kit, lo, pad=pad, second=second)
    return fn


def st_title(S, act):
    # the home theme: a laid-back bounce with a kalimba hook, a whistle answer and soft claps
    prog = ["C", "Am", "F", "G", "C", "Am", "Dm", "G"]
    hook = notes(tune(84, "pent", 9187))
    for bar, c in enumerate(prog):
        r = root(c, 36)
        for m in vc(c, 55): S.put("music", i_strings(m, S.st * 15, 0.45, False, 2600.0), S.T(bar, 0), 0.07, 0, 0.3)
        for st_, o in ((0, 0), (6, 12), (10, 0)): S.put("music", i_bass(r + o, S.st * 2, 700.0, 0.1, 0.5, 1.2), S.T(bar, st_), 0.2, 0, 0)
        S.kick(k_kick(130, 48, 0.03, 0.25, 0.3, 1.4, 0.45), bar, 0, 0.5)
        S.put("drums", k_clap(0.3, 0.1), S.T(bar, 8), 0.22, 0.05, 0.2)
        for st_ in (2, 6, 10, 14): S.put("drums", k_hat(True, 0.08), S.T(bar, st_), 0.07, 0.3)
    S.seq("music", lambda m, d: i_kalimba(m, 0.5), hook, 0, 0.3, 0.12, 0.3, 0.2)


SPECS = board_styles()
for key, spec in SPECS.items():
    style(key, spec[0], 16, spec[0], 16, 1.3, 1.3, sc=(0.04, 0.0), bal_a=(0.0, 0.0, -1.0), bal_c=(0.0, 0.0, -1.0))(make_style(spec))
style("title", 98, 8, 98, 8, 1.6, 1.6, sc=(0.0, 0.0), bal_a=(0.0, 0.0, -1.0), bal_c=(-2.0, 0.0, -2.0))(st_title)


def run_music():
    for key, spec in STYLES.items():
        act = key != "title"
        v = "action" if act else "calm"
        if ONLY and not ({key, f"{key}_{v}", "music"} & ONLY): continue
        bpm, bars, rt, sc, sw, dl, bal = spec["a" if act else "c"]
        S = Song(f"chop_{key}_{v}", bpm, bars, rt, sw)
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

    def chirp(f0, f1, d, g):
        n_ = ns(d); t_ = tt(n_)
        return np.sin(2 * np.pi * np.cumsum(f0 * ((f1 / f0) ** (t_ / d))) / SR) * env(n_, 0.003, d * 0.4) * g

    def thunk(f=180.0, d=0.18, g=0.6):
        # a knife into a wooden board: a pitched-down knock with a short woody body
        n_ = ns(d + 0.1); t_ = tt(n_)
        return (np.sin(2 * np.pi * np.cumsum(f * (0.55 ** (t_ / 0.05))) / SR) * env(n_, 0.0005, d * 0.3) * g
                + lp(nz(n_), 2400) * env(n_, 0.0005, 0.012) * g * 0.7)

    # flip: a swish that spins (two quick air passes)
    n = ns(0.45); y = np.zeros(n)
    for i in range(3): put(y, bp(nz(ns(0.12)), 1200 + i * 600, 7000) * env(ns(0.12), 0.015, 0.04) * (0.45 - i * 0.1), i * 0.09, 1.0)
    S_["flip"] = y
    # air: a lighter, higher swish for a hop in the air
    n = ns(0.3); y = np.zeros(n)
    put(y, bp(nz(ns(0.16)), 2200, 9000) * env(ns(0.16), 0.01, 0.05) * 0.4, 0, 1.0); put(y, chirp(500, 900, 0.12, 0.08), 0, 1.0)
    S_["air"] = y
    # slice: a crisp cut and a wet squelch
    n = ns(0.45); y = np.zeros(n)
    put(y, bp(nz(ns(0.05)), 3200, 12000) * env(ns(0.05), 0.001, 0.012) * 0.75, 0, 1.0)
    put(y, lp(nz(ns(0.16)), 1300) * env(ns(0.16), 0.003, 0.05) * 0.6, 0.012, 1.0)
    put(y, chirp(1000, 340, 0.1, 0.14), 0.01, 1.0)
    S_["slice"] = y
    # stick: the knife thunks into the track, with a tiny steel ring
    n = ns(0.6); y = np.zeros(n)
    put(y, thunk(190, 0.2, 0.75), 0, 1.0); put(y, glassy(2350, 0.4, 0.12, 0.6), 0.004, 0.06)
    S_["stick"] = y
    # clank: the handle bounces off
    n = ns(0.5); y = np.zeros(n)
    put(y, glassy(1180, 0.35, 0.08, 1.4), 0, 0.25); put(y, glassy(1730, 0.3, 0.05, 1.2), 0.002, 0.15); put(y, thunk(260, 0.08, 0.35), 0, 1.0)
    S_["clank"] = y
    # spike: a crystal shatter and a heavy stab
    n = ns(1.5); y = np.zeros(n)
    for i, f in enumerate((2637, 3136, 3951, 4699, 2093)): put(y, glassy(f, 0.6, 0.18 + i * 0.03, 1.5), i * 0.018, 0.13)
    put(y, hp(nz(ns(0.5)), 4000) * env(ns(0.5), 0.001, 0.12) * 0.35, 0, 1.0)
    put(y, np.sin(2 * np.pi * np.cumsum(110 * (0.4 ** (tt(ns(0.6)) / 0.4))) / SR) * env(ns(0.6), 0.002, 0.25) * 0.7, 0, 1.0)
    S_["spike"] = y
    # fall: a falling whistle
    n = ns(1.3); y = np.zeros(n)
    put(y, chirp(1400, 260, 1.1, 0.22), 0, 1.0)
    S_["fall"] = y
    # line: crossing the finish line — a quick rising brass hit
    n = ns(0.9); y = np.zeros(n)
    for i, m in enumerate((72, 79, 84)): put(y, mono(i_brass(m, 0.25, True, 3200.0)), i * 0.05, 0.22)
    put(y, mono(k_crash(0.8, 0.3)), 0.1, 0.18)
    S_["line"] = y
    # pad: landing on a multiplier pad — bells and a thunk (the game raises the pitch for bigger pads)
    n = ns(1.6); y = np.zeros(n)
    put(y, thunk(170, 0.2, 0.6), 0, 1.0)
    for i, m in enumerate((84, 88, 91, 96)): put(y, i_bell(m, 1.2), 0.04 + i * 0.05, 0.16)
    S_["pad"] = y
    # cash: a register ching
    n = ns(1.0); y = np.zeros(n)
    put(y, glassy(2093, 0.8, 0.3), 0, 0.35); put(y, glassy(2637, 0.7, 0.25), 0.06, 0.3); put(y, thunk(400, 0.05, 0.25), 0, 1.0)
    S_["cash"] = y
    # win: a bright fanfare
    n = ns(2.6); y = np.zeros(n)
    for i, m in enumerate((72, 76, 79, 84, 88)): put(y, i_marimba(m, 0.4), i * 0.08, 0.32)
    for i, m in enumerate((72, 76, 79, 84)): put(y, mono(i_brass(m, 0.5, True, 3000.0)), 0.4, 0.1)
    for m in (84, 88, 91, 96): put(y, i_bell(m, 1.3), 0.45, 0.12)
    S_["win"] = y
    # star: a ding
    n = ns(1.0); y = np.zeros(n)
    put(y, glassy(1568, 0.9, 0.35), 0, 0.5); put(y, glassy(2093, 0.7, 0.25), 0.02, 0.25)
    S_["star"] = y
    # world: a world complete — brass and bells
    n = ns(3.2); y = np.zeros(n)
    for i, m in enumerate((67, 72, 76, 79)): put(y, mono(i_trumpet(m, 0.16)), i * 0.12, 0.28)
    for m in (60, 64, 67, 72): put(y, mono(i_brass(m, 1.4, False, 3000.0)), 0.5, 0.12)
    for m in (84, 88, 91, 96): put(y, i_bell(m, 1.6), 0.6, 0.12)
    S_["world"] = y
    # lose: a sliding-down toy piano
    n = ns(1.3); y = np.zeros(n)
    for i, m in enumerate((79, 75, 72, 67)): put(y, i_toypiano(m, 0.4), i * 0.15, 0.32)
    S_["lose"] = y
    # open: a rising swish and a chime
    n = ns(1.2); y = np.zeros(n)
    put(y, chirp(300, 1700, 0.4, 0.15), 0, 1.0)
    for i, m in enumerate((79, 84, 88, 91)): put(y, i_celesta(m, 0.6), 0.15 + i * 0.07, 0.18)
    S_["open"] = y
    # buy: a new knife — a sharpening swipe and a sparkle
    n = ns(1.2); y = np.zeros(n)
    put(y, bp(nz(ns(0.35)), 3000, 11000) * env(ns(0.35), 0.05, 0.1) * 0.4, 0, 1.0)
    for i, m in enumerate((88, 91, 96, 100)): put(y, glassy(440.0 * 2 ** ((m - 69) / 12), 0.6, 0.25), 0.3 + i * 0.06, 0.15)
    S_["buy"] = y
    for k_, y in S_.items():
        write_wav(f"sfx_chop_{k_}", st2(fade(np.asarray(y, dtype=np.float64), 0.0005, 0.02)), peak=0.85)
        print("sfx", k_, flush=True)


if __name__ == "__main__":
    import time
    t0 = time.time()
    sfx()
    run_music()
    mf = os.path.join(OUT, "manifest_chop.json")
    with open(mf, "w") as fh: json.dump(META, fh, indent=1)
    print("done in %.1fs" % (time.time() - t0))
