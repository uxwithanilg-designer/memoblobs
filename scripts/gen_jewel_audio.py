"""Starjewel Blocks sound pack — all new music for this game: a dreamy title theme and one track per galaxy (twenty),
built as sparkly space-pop: glassy bells, celesta and glockenspiel hooks over warm pads, pulsing synth bass and a
four-on-the-floor, chip-tune, half-time or pop beat, each galaxy with its own key, tempo (96-150 bpm), chords and tune.
Effects (all crystal-and-glass sounds): pick up, place, the snap back, line shatters (one, two, three+ lines), combo,
star collect, ice crack, stone chip, bomb tick, explosion, defuse, goal complete, win, lose, the Jewel Rush pling,
open, hammer, shuffle, a star ding and the deal. All original, all synthesised.

usage: python scripts/gen_jewel_audio.py <momo/tools> <out-wav-dir> [--mp3 <public/audio/arcade>] [names...]
  Files: music_jewel_<key>_<action|calm>, sfx_jewel_<name>.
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
    T_ = lambda k, root, mode: notes(tune(root, mode, sum(map(ord, k)) * 911 + 17))
    bell = lambda m, d: i_bell(m, 0.6)
    cel = lambda m, d: i_celesta(m, 0.5)
    glock = lambda m, d: i_glock(m, 0.45)
    harp = lambda m, d: i_harp(m, 0.5)
    pluck = lambda m, d: mono(i_synthpluck(m, 0.35))
    saw = lambda m, d: i_ssaw(m, min(d, 0.3), 5200.0)
    piano = lambda m, d: i_epiano(m, min(d, 0.45))
    kal = lambda m, d: i_kalimba(m, 0.45)
    toy = lambda m, d: i_toypiano(m, 0.4)
    mar = lambda m, d: i_marimba(m, 0.35)
    whistle = lambda m, d: flute(m, d)
    choir = lambda m, d: i_choir(m, d, 0.45)
    strings = lambda c: (lambda m, d: i_strings(m, d, 0.22, False, c))
    rock = lambda S, bar: kit_rock(S, bar)
    # name: (bpm, prog, hook, lead, stabs, bass, kit, lo, pad, second, arp)
    return {
        "starlight": (112, ["C", "G", "Am", "F"], T_("starlight", 84, "maj"), cel, stabs(pluck, (2, 6, 10, 14), 0.08), bass_pulse(900.0), kit_pop, 36, strings(3400.0), bell, True),
        "nebula": (104, ["Fm", "Db", "Ab", "Eb"], T_("nebula", 89, "min"), bell, stabs(piano, (3, 7, 11, 15), 0.07), bass_sub, kit_dark, 29, choir, glock, True),
        "comet": (124, ["D", "Bm", "G", "A"], T_("comet", 86, "lyd"), glock, stabs(harp, (2, 6, 10, 14), 0.08), bass_pulse(950.0), kit_edm, 26, strings(3600.0), whistle, True),
        "aurora": (98, ["Em", "C", "G", "D"], T_("aurora", 88, "dor"), harp, stabs(cel, (3, 7, 11, 15), 0.07), bass_sub, kit_dark, 28, choir, bell, False),
        "ruby": (128, ["Am", "F", "C", "G"], T_("ruby", 81, "min"), saw, stabs(pluck, (2, 6, 10, 14), 0.08), bass_reese, kit_edm, 33, choir, glock, True),
        "sapphire": (116, ["Bb", "Gm", "Eb", "F"], T_("sapphire", 82, "maj"), piano, stabs(glock, (2, 6, 10, 14), 0.07), bass_pulse(850.0), kit_pop, 34, strings(3000.0), cel, True),
        "emerald": (120, ["G", "Em", "C", "D"], T_("emerald", 79, "pent"), kal, stabs(mar, (2, 6, 10, 14), 0.09), bass_walk, kit_pop, 31, None, whistle, False),
        "topaz": (132, ["E", "C#m", "A", "B"], T_("topaz", 88, "mix"), whistle, stabs(kal, (3, 7, 11, 15), 0.09), bass_pulse(1000.0), kit_gallop, 28, strings(3200.0), bell, False),
        "amethyst": (100, ["Dm", "Bb", "F", "C"], T_("amethyst", 86, "dor"), cel, stabs(piano, (3, 7, 11, 15), 0.07), bass_sub, kit_dark, 26, choir, harp, True),
        "opal": (118, ["A", "F#m", "D", "E"], T_("opal", 85, "pent"), mar, stabs(glock, (2, 6, 10, 14), 0.08), bass_walk, kit_swing, 33, None, cel, False),
        "crystal": (126, ["Cm", "Ab", "Eb", "Bb"], T_("crystal", 84, "min"), glock, stabs(saw, (2, 6, 10, 14), 0.06), bass_reese, kit_edm, 36, choir, pluck, True),
        "solar": (138, ["F", "C", "Dm", "Bb"], T_("solar", 89, "maj"), toy, stabs(pluck, (2, 6, 10, 14), 0.08), bass_chip, kit_chip, 29, None, glock, True),
        "lunar": (96, ["Am", "Em", "F", "G"], T_("lunar", 81, "dor"), piano, stabs(harp, (3, 7, 11, 15), 0.07), bass_sub, kit_dark, 33, strings(2800.0), whistle, False),
        "meteor": (148, ["Em", "C", "D", "B"], T_("meteor", 76, "min"), saw, stabs(pluck, (2, 6, 10, 14), 0.07), bass_reese, rock, 28, choir, bell, True),
        "pulsar": (130, ["Gm", "Eb", "Bb", "F"], T_("pulsar", 79, "min"), pluck, stabs(glock, (2, 6, 10, 14), 0.08), bass_pulse(900.0), kit_edm, 31, choir, saw, True),
        "quasar": (122, ["Db", "Bbm", "Gb", "Ab"], T_("quasar", 85, "lyd"), bell, stabs(cel, (2, 6, 10, 14), 0.07), bass_sub, kit_pop, 25, strings(3800.0), pluck, True),
        "twilight": (108, ["Ab", "Fm", "Db", "Eb"], T_("twilight", 80, "maj"), piano, stabs(kal, (3, 7, 11, 15), 0.08), bass_walk, kit_swing, 32, strings(2600.0), cel, False),
        "diamond": (114, ["E", "B", "C#m", "A"], T_("diamond", 88, "lyd"), glock, stabs(bell, (2, 6, 10, 14), 0.06), bass_pulse(880.0), kit_pop, 28, choir, harp, True),
        "supernova": (150, ["Dm", "Bb", "C", "A"], T_("supernova", 74, "min"), saw, stabs(pluck, (2, 6, 10, 14), 0.08), bass_reese, rock, 26, choir, glock, True),
        "crown": (126, ["C", "Am", "F", "G"], T_("crown", 84, "maj"), cel, stabs(glock, (3, 7, 11, 15), 0.08), bass_pulse(1100.0), kit_edm, 36, strings(4000.0), bell, True),
    }


def make_style(spec):
    bpm, prog, hook, lead, chords, bass, kit, lo, pad, second, arp = spec
    def fn(S, act): runner(S, prog, hook, lead, chords, bass, kit, lo, pad=pad, arp=arp, second=second)
    return fn



def st_title(S, act):
    # the title: a slow, starry theme — celesta over warm strings and a soft half-time pulse
    prog = ["C", "Am", "F", "G", "C", "Em", "F", "G"]
    hook = notes(tune(84, "maj", 4417))
    for bar, c in enumerate(prog):
        r = root(c, 36)
        for m in vc(c, 60): S.put("music", i_strings(m, S.st * 15, 0.4, False, 3000.0), S.T(bar, 0), 0.06, 0, 0.35)
        for st_, o in ((0, 0), (6, 7), (8, 12), (14, 7)): S.put("music", i_bass(r + o, S.st * 3, 650.0, 0.1, 0.5, 1.2), S.T(bar, st_), 0.17, 0, 0)
        S.kick(k_kick(100, 44, 0.03, 0.3, 0.3, 1.4, 0.5), bar, 0, 0.4)
        S.put("drums", k_clap(0.3, 0.1), S.T(bar, 8), 0.12, 0.05, 0.3)
        for st_ in range(0, 16, 4): S.put("drums", plip(91 + (bar + st_) % 5), S.T(bar, st_ + 2), 0.07, 0.4 if st_ % 8 else -0.4, 0.3)
    S.seq("music", lambda m, d: i_celesta(m, 0.6), hook, 0, 0.26, 0.15, 0.35, 0.25)


SPECS = board_styles()
for key, spec in SPECS.items():
    style(key, spec[0], 16, spec[0], 16, 1.3, 1.3, sc=(0.03, 0.0), bal_a=(0.0, 0.0, -1.0), bal_c=(0.0, 0.0, -1.0))(make_style(spec))
style("title", 96, 8, 96, 8, 1.6, 1.6, sc=(0.0, 0.0), bal_a=(0.0, 0.0, -1.0), bal_c=(-2.0, 0.0, -2.0))(st_title)


def run_music():
    for key, spec in STYLES.items():
        act = key != "title"
        v = "action" if act else "calm"
        if ONLY and not ({key, f"{key}_{v}", "music"} & ONLY): continue
        bpm, bars, rt, sc, sw, dl, bal = spec["a" if act else "c"]
        S = Song(f"jewel_{key}_{v}", bpm, bars, rt, sw)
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

    def hiss(d, dec, g, lo=3000.0):
        return bp(nz(ns(d)), lo, 11000.0) * env(ns(d), 0.0008, dec) * g

    def shatter(d=0.6, g=0.5, seed=1):
        # many tiny glass tinkles over a bright noise burst
        r = random.Random(seed); n_ = ns(d); y_ = np.zeros(n_)
        put(y_, hiss(0.25, 0.06, 0.5), 0, 1.0)
        for k in range(14): put(y_, glassy(r.uniform(2200, 6200), 0.25, r.uniform(0.03, 0.09)), r.uniform(0, d * 0.5), r.uniform(0.05, 0.12))
        return y_ * g

    # pick: a light glassy lift
    n = ns(0.3); y = np.zeros(n); put(y, glassy(hz(88), 0.25, 0.05), 0, 0.25); put(y, chirp(500, 900, 0.08, 0.1), 0, 1.0); S_["pick"] = y
    # place: a solid gem clack
    n = ns(0.35); y = np.zeros(n); put(y, thump(160, 0.12, 0.5), 0, 1.0); put(y, glassy(hz(76), 0.2, 0.04, 0.6), 0, 0.3); put(y, hiss(0.05, 0.012, 0.4, 1500.0), 0, 1.0); S_["place"] = y
    # back: a soft whoosh back to the tray
    n = ns(0.35); y = np.zeros(n); put(y, chirp(700, 300, 0.2, 0.15), 0, 1.0); S_["back"] = y
    # clears: a glass shatter with a rising chord — bigger for more lines
    for k_, chord in (("clear1", (76, 83)), ("clear2", (76, 80, 83, 88)), ("clear3", (76, 80, 83, 88, 92, 95))):
        n = ns(1.4); y = np.zeros(n)
        put(y, shatter(0.8, 0.6 + 0.15 * len(chord) / 6, len(chord)), 0, 1.0)
        for i, m in enumerate(chord): put(y, i_celesta(m, 0.7), 0.03 + i * 0.045, 0.2)
        if k_ == "clear3": put(y, chirp(200, 1200, 0.5, 0.15), 0, 1.0)
        S_[k_] = y
    # combo: a quick glock run
    n = ns(0.9); y = np.zeros(n)
    for i, m in enumerate((84, 88, 91, 96)): put(y, i_glock(m, 0.4), i * 0.05, 0.25)
    S_["combo"] = y
    # star: a twinkly collect
    n = ns(1.1); y = np.zeros(n); put(y, glassy(hz(96), 0.8, 0.3), 0, 0.35); put(y, glassy(hz(100), 0.7, 0.25), 0.07, 0.3); put(y, chirp(1200, 2400, 0.25, 0.08), 0, 1.0); S_["star"] = y
    # ice: a crack and crunchy tinkles
    n = ns(0.7); y = np.zeros(n); put(y, hiss(0.08, 0.02, 0.6, 2500.0), 0, 1.0); put(y, shatter(0.5, 0.4, 7), 0.02, 1.0); S_["ice"] = y
    # stone: a rocky chip
    n = ns(0.6); y = np.zeros(n); put(y, thump(120, 0.2, 0.6), 0, 1.0); put(y, lp(nz(ns(0.2)), 1800) * env(ns(0.2), 0.001, 0.05) * 0.6, 0, 1.0); S_["stone"] = y
    # tick: a bomb tick-tock warning
    n = ns(0.5); y = np.zeros(n); put(y, glassy(1800, 0.06, 0.015), 0, 0.3); put(y, glassy(1400, 0.06, 0.015), 0.22, 0.3); S_["tick"] = y
    # boom: an explosion
    n = ns(2.0); y = np.zeros(n); put(y, lp(nz(ns(1.6)), 900) * env(ns(1.6), 0.002, 0.5) * 0.9, 0, 1.0); put(y, thump(60, 0.8, 0.9), 0, 1.0); put(y, shatter(1.0, 0.3, 3), 0.05, 1.0); S_["boom"] = y
    # defuse: a fizzle and a relief chime
    n = ns(1.0); y = np.zeros(n); put(y, hiss(0.4, 0.12, 0.3), 0, 1.0)
    for i, m in enumerate((79, 84)): put(y, i_celesta(m, 0.5), 0.2 + i * 0.08, 0.22)
    S_["defuse"] = y
    # goal: a goal complete chime
    n = ns(1.3); y = np.zeros(n)
    for i, m in enumerate((79, 83, 86, 91)): put(y, i_bell(m, 0.9), i * 0.06, 0.16)
    S_["goal"] = y
    # win: a sparkling fanfare
    n = ns(2.6); y = np.zeros(n)
    for i, m in enumerate((72, 76, 79, 84, 88)): put(y, i_celesta(m, 0.6), i * 0.08, 0.3)
    for m in (84, 88, 91, 96): put(y, i_bell(m, 1.4), 0.45, 0.12)
    put(y, shatter(1.2, 0.3, 11), 0.4, 1.0)
    S_["win"] = y
    # lose: a falling glassy sigh
    n = ns(1.6); y = np.zeros(n)
    for i, m in enumerate((76, 72, 69, 64)): put(y, i_celesta(m, 0.6), i * 0.16, 0.25)
    S_["lose"] = y
    # rush: the Jewel Rush pling (pitched up as it repeats)
    n = ns(0.45); y = np.zeros(n); put(y, glassy(hz(91), 0.35, 0.09), 0, 0.3); put(y, glassy(hz(98), 0.3, 0.06), 0.03, 0.18); S_["rush"] = y
    # open: a rising shimmer
    n = ns(1.2); y = np.zeros(n); put(y, chirp(300, 1600, 0.4, 0.1), 0, 1.0)
    for i, m in enumerate((84, 88, 91, 96)): put(y, i_glock(m, 0.6), 0.15 + i * 0.07, 0.16)
    S_["open"] = y
    # hammer: a big bonk and a crack
    n = ns(0.8); y = np.zeros(n); put(y, thump(90, 0.3, 0.9), 0, 1.0); put(y, shatter(0.5, 0.45, 5), 0.02, 1.0); S_["hammer"] = y
    # shuffle: a riffle of glass
    n = ns(0.8); y = np.zeros(n)
    for i in range(9): put(y, glassy(hz(84 + (i * 5) % 12), 0.08, 0.02), i * 0.045, 0.14)
    S_["shuffle"] = y
    # ding: a star ding
    n = ns(1.0); y = np.zeros(n); put(y, glassy(1568, 0.9, 0.35), 0, 0.5); put(y, glassy(2093, 0.7, 0.25), 0.02, 0.25); S_["ding"] = y
    # deal: three soft taps
    n = ns(0.5); y = np.zeros(n)
    for i in range(3): put(y, glassy(hz(79 + i * 4), 0.1, 0.03), i * 0.06, 0.12)
    S_["deal"] = y
    for k_, y in S_.items():
        write_wav(f"sfx_jewel_{k_}", st2(fade(np.asarray(y, dtype=np.float64), 0.0005, 0.02)), peak=0.85)
        print("sfx", k_, flush=True)


if __name__ == "__main__":
    import time
    t0 = time.time()
    sfx()
    run_music()
    mf = os.path.join(OUT, "manifest_jewel.json")
    with open(mf, "w") as fh: json.dump(META, fh, indent=1)
    print("done in %.1fs" % (time.time() - t0))
