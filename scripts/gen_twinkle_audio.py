"""Twinkle Tap sound pack — all new music for this game: a dreamy space home theme and one track per galaxy (twenty),
built on a COSMIC groove (a soft four-on-the-floor, finger snaps, airy shakers, a deep pulse or sub bass) with sparkling
16th-note arpeggios, choir and string pads and a different lead each: glockenspiel, celesta, music box, synth pluck,
kalimba, electric piano, super-saw, whistle and soft brass. Each galaxy has its own key, tempo (100–138 bpm), chords and
tune; the deep and storm galaxies go darker. Effects: a star tap (a bright twinkle, pitched around), a golden star (a
sparkle run), a planet burst (a boing and bells), a meteor (a whoosh and a crunch), an alien laser (a little pew), a
boss hit (a heavy thump) and the boss breaking (a crystal explosion), a star zipping off, the hyperspace warp (a rising
sweep and a boom), Star Rain, Star Chain, Overdrive, Meteor Storm, buying an upgrade, sector clear, boss fail, galaxy
cleared, combo and open. All original, all synthesised.

usage: python scripts/gen_twinkle_audio.py <momo/tools> <out-wav-dir> [--mp3 <public/audio/arcade>] [names...]
  Files: music_twinkle_<key>_<action|calm>, sfx_twinkle_<name>.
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
    """a 32-note floating hook: a rising motif, its echo higher, the motif again, a soft landing"""
    sc, r = SCALES[mode], random.Random(seed)
    deg = lambda d: root + 12 * (d // len(sc)) + sc[d % len(sc)]
    walk, d = [], r.choice([0, 2, 4])
    for _ in range(8):
        walk.append(d); d = max(-1, min(10, d + r.choice([-2, -1, 1, 1, 2, 3])))
    a = walk
    b = [x + 2 for x in walk[:6]] + [walk[6] + 3, walk[7] + 4]
    a2 = walk[:5] + [walk[5] + 1, walk[6], walk[3]]
    c = [walk[0] + 4, walk[0] + 3, walk[0] + 2, walk[0] + 4, walk[0] + 2, walk[0] + 1, walk[0] - 1, walk[0]]
    return [deg(x) for x in a + b + a2 + c]


def kit_cosmic(S, bar):
    """the cosmic kit: a round four-on-the-floor, snaps on 2 and 4, airy shakers, an open hat lift every other bar"""
    for st_ in (0, 4, 8, 12): S.kick(k_kick(120, 46, 0.03, 0.3, 0.25, 1.3, 0.5), bar, st_, 0.5 if st_ in (0, 8) else 0.4)
    for st_ in (4, 12): S.put("drums", k_clap(0.25, 0.07, 1400.0, 8000.0), S.T(bar, st_), 0.26, 0.1, 0.24)
    for st_ in range(0, 16, 2): S.put("drums", k_shaker(), S.T(bar, st_ + 1), 0.08, -0.35 if st_ % 4 else 0.35)
    if bar % 2: S.put("drums", k_hat(True, 0.12), S.T(bar, 14), 0.1, 0.3)


def kit_deep(S, bar):
    """the deep kit: half-time, a soft deep kick and a rim"""
    S.kick(k_kick(100, 40, 0.04, 0.4, 0.2, 1.2, 0.7), bar, 0, 0.6)
    if bar % 2: S.kick(k_kick(100, 40, 0.04, 0.4, 0.2, 1.2, 0.7), bar, 10, 0.42)
    S.put("drums", k_clap(0.3, 0.1, 1200.0, 7000.0), S.T(bar, 8), 0.28, 0.0, 0.3)
    for st_ in range(0, 16, 4): S.put("drums", k_shaker(), S.T(bar, st_ + 2), 0.07, 0.3)


def board_styles():
    T_ = lambda k, root, mode: notes(tune(root, mode, sum(map(ord, k)) * 173 + 29))
    glock = lambda m, d: i_glock(m, 0.5)
    cel = lambda m, d: i_celesta(m, 0.55)
    box = lambda m, d: i_musicbox(m, 0.6)
    pluck = lambda m, d: mono(i_synthpluck(m, 0.4))
    kal = lambda m, d: i_kalimba(m, 0.5)
    piano = lambda m, d: i_epiano(m, min(d, 0.5))
    saw = lambda m, d: i_ssaw(m, min(d, 0.3), 5200.0)
    whistle = lambda m, d: flute(m, d)
    brass = lambda m, d: mono(i_brass(m, d, True, 2600.0))
    choir = lambda m, d: i_choir(m, d, 0.5)
    strings = lambda c: (lambda m, d: i_strings(m, d, 0.25, False, c))
    # name: (bpm, prog, hook, lead, stabs, bass, kit, lo, pad, second, arp)
    return {
        "candy": (118, ["F", "Dm", "Bb", "C"], T_("candy", 89, "maj"), glock, stabs(pluck, (2, 6, 10, 14), 0.08), bass_pulse(800.0), kit_cosmic, 29, choir, cel, True),
        "aqua": (110, ["Em", "C", "G", "D"], T_("aqua", 88, "dor"), cel, stabs(kal, (3, 7, 11, 15), 0.08), bass_sub, kit_cosmic, 28, strings(3000.0), whistle, True),
        "ember": (126, ["Am", "F", "C", "G"], T_("ember", 81, "min"), saw, stabs(pluck, (2, 6, 10, 14), 0.08), bass_pulse(900.0), kit_cosmic, 33, choir, brass, True),
        "mint": (114, ["C", "Am", "F", "G"], T_("mint", 84, "pent"), kal, stabs(glock, (3, 7, 11, 15), 0.07), bass_pulse(760.0), kit_cosmic, 36, strings(3200.0), whistle, False),
        "violet": (108, ["Dm", "Bb", "Gm", "A"], T_("violet", 86, "min"), box, stabs(cel, (2, 6, 10, 14), 0.07), bass_sub, kit_cosmic, 26, choir, glock, True),
        "sunset": (120, ["D", "Bm", "G", "A"], T_("sunset", 86, "maj"), piano, stabs(pluck, (2, 6, 10, 14), 0.08), bass_pulse(850.0), kit_cosmic, 26, strings(3400.0), whistle, True),
        "frost": (104, ["Am", "Em", "F", "C"], T_("frost", 81, "dor"), cel, stabs(box, (3, 7, 11, 15), 0.07), bass_sub, kit_deep, 33, choir, glock, True),
        "jungle": (122, ["G", "Em", "C", "D"], T_("jungle", 79, "pent"), kal, stabs(lambda m, d: i_marimba(m, 0.35), (2, 6, 10, 14), 0.09), bass_walk, kit_cosmic, 31, strings(3000.0), whistle, False),
        "rose": (112, ["Bb", "Gm", "Eb", "F"], T_("rose", 82, "lyd"), glock, stabs(piano, (2, 6, 10, 14), 0.07), bass_pulse(780.0), kit_cosmic, 34, choir, cel, True),
        "gold": (128, ["E", "C#m", "A", "B"], T_("gold", 88, "maj"), brass, stabs(saw, (2, 6, 10, 14), 0.07), bass_pulse(950.0), kit_cosmic, 28, strings(3600.0), glock, True),
        "deep": (100, ["Cm", "Ab", "Eb", "Bb"], T_("deep", 84, "min"), piano, stabs(pluck, (3, 7, 11, 15), 0.06), bass_sub, kit_deep, 24, choir, cel, True),
        "lemon": (124, ["A", "D", "E", "A"], T_("lemon", 81, "mix"), pluck, stabs(glock, (2, 6, 10, 14), 0.08), bass_pulse(900.0), kit_cosmic, 33, strings(3600.0), kal, True),
        "coral": (116, ["F", "C", "Dm", "Bb"], T_("coral", 77, "pent"), whistle, stabs(kal, (3, 7, 11, 15), 0.08), bass_walk, kit_cosmic, 29, strings(3200.0), box, False),
        "storm": (130, ["Em", "C", "D", "B"], T_("storm", 76, "min"), saw, stabs(pluck, (2, 6, 10, 14), 0.07), bass_reese, kit_deep, 28, choir, brass, True),
        "berry": (118, ["G", "Bm", "C", "D"], T_("berry", 79, "lyd"), cel, stabs(piano, (2, 6, 10, 14), 0.07), bass_pulse(820.0), kit_cosmic, 31, choir, whistle, True),
        "lava": (134, ["Dm", "Bb", "C", "A"], T_("lava", 74, "min"), brass, stabs(saw, (2, 6, 10, 14), 0.07), bass_reese, kit_cosmic, 26, choir, pluck, True),
        "pearl": (106, ["C", "G", "Am", "F"], T_("pearl", 84, "maj"), box, stabs(cel, (3, 7, 11, 15), 0.07), bass_sub, kit_deep, 36, strings(3000.0), glock, True),
        "neon": (138, ["Am", "F", "G", "Em"], T_("neon", 81, "dor"), saw, stabs(pluck, (2, 6, 10, 14), 0.08), bass_pulse(1100.0), kit_cosmic, 33, choir, glock, True),
        "dream": (102, ["Eb", "Cm", "Ab", "Bb"], T_("dream", 87, "lyd"), cel, stabs(box, (2, 6, 10, 14), 0.06), bass_sub, kit_deep, 27, choir, whistle, True),
        "crown": (126, ["C", "Am", "F", "G"], T_("crown", 84, "maj"), brass, stabs(glock, (2, 6, 10, 14), 0.08), bass_pulse(950.0), kit_cosmic, 36, strings(3800.0), saw, True),
    }


def make_style(spec):
    bpm, prog, hook, lead, chords, bass, kit, lo, pad, second, arp = spec
    def fn(S, act): runner(S, prog, hook, lead, chords, bass, kit, lo, pad=pad, arp=arp, second=second)
    return fn


def st_title(S, act):
    # the home theme: floating music box over a choir, a slow heartbeat kick and a twinkling arp
    prog = ["C", "Am", "F", "G", "C", "Em", "F", "G"]
    hook = notes(tune(84, "pent", 7717))
    for bar, c in enumerate(prog):
        r = root(c, 36)
        for m in vc(c, 55): S.put("music", i_choir(m, S.st * 15, 0.45), S.T(bar, 0), 0.07, 0, 0.35)
        S.put("music", i_bass(r, S.st * 8, 600.0, 0.12, 0.6, 1.2), S.T(bar, 0), 0.2, 0, 0)
        S.kick(k_kick(100, 42, 0.04, 0.4, 0.2, 1.2, 0.6), bar, 0, 0.4)
        if bar >= 2: arp16(S, bar, c, 0.07, 72, every=2, bright=7000.0)
    S.seq("music", lambda m, d: i_musicbox(m, 0.7), hook, 0, 0.3, 0.12, 0.35, 0.25)


SPECS = board_styles()
for key, spec in SPECS.items():
    style(key, spec[0], 16, spec[0], 16, 1.4, 1.4, sc=(0.03, 0.0), bal_a=(0.0, 0.0, -1.0), bal_c=(0.0, 0.0, -1.0))(make_style(spec))
style("title", 92, 8, 92, 8, 1.8, 1.8, sc=(0.0, 0.0), bal_a=(0.0, 0.0, -1.0), bal_c=(-2.0, 0.0, -2.0))(st_title)


def run_music():
    for key, spec in STYLES.items():
        act = key != "title"
        v = "action" if act else "calm"
        if ONLY and not ({key, f"{key}_{v}", "music"} & ONLY): continue
        bpm, bars, rt, sc, sw, dl, bal = spec["a" if act else "c"]
        S = Song(f"twinkle_{key}_{v}", bpm, bars, rt, sw)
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

    # tap: a bright twinkle — a glass ping with a tiny upward shimmer
    n = ns(0.6); y = np.zeros(n)
    put(y, glassy(hz(91), 0.5, 0.14, 1.3), 0, 0.4); put(y, glassy(hz(98), 0.4, 0.08), 0.03, 0.18); put(y, chirp(2400, 4200, 0.06, 0.05), 0, 1.0)
    S_["tap"] = y
    # gold: a sparkle run
    n = ns(1.2); y = np.zeros(n)
    for i, m in enumerate((88, 91, 95, 98, 100, 103)): put(y, glassy(hz(m), 0.6, 0.22), i * 0.04, 0.2)
    S_["gold"] = y
    # planet: a round boing and a bell
    n = ns(1.0); y = np.zeros(n)
    put(y, chirp(160, 420, 0.25, 0.45), 0, 1.0); put(y, i_bell(84, 0.9), 0.05, 0.18); put(y, i_bell(88, 0.8), 0.1, 0.12)
    S_["planet"] = y
    # meteor: a whoosh and a crunch
    n = ns(1.0); y = np.zeros(n)
    put(y, bp(nz(ns(0.45)), 500, 4000) * env(ns(0.45), 0.08, 0.15) * 0.45, 0, 1.0)
    put(y, lp(nz(ns(0.3)), 1800) * env(ns(0.3), 0.001, 0.08) * 0.7, 0.35, 1.0); put(y, thump(70, 0.3, 0.5), 0.35, 1.0)
    S_["meteor"] = y
    # laser: a little pew
    n = ns(0.3); y = np.zeros(n)
    put(y, chirp(2200, 500, 0.14, 0.35), 0, 1.0)
    S_["laser"] = y
    # boss: a heavy hit on the giant star
    n = ns(0.6); y = np.zeros(n)
    put(y, thump(85, 0.3, 0.75), 0, 1.0); put(y, glassy(hz(79), 0.4, 0.1, 1.5), 0, 0.15)
    S_["boss"] = y
    # bossbreak: a crystal explosion and a falling sparkle
    n = ns(2.2); y = np.zeros(n)
    put(y, thump(60, 0.8, 0.9), 0, 1.0); put(y, lp(nz(ns(1.2)), 2500) * env(ns(1.2), 0.002, 0.4) * 0.5, 0, 1.0)
    for i, m in enumerate((100, 96, 93, 91, 88, 84, 81, 79)): put(y, glassy(hz(m), 0.7, 0.25, 1.4), 0.1 + i * 0.07, 0.17)
    S_["bossbreak"] = y
    # zip: a star zipping off
    n = ns(0.35); y = np.zeros(n)
    put(y, bp(nz(ns(0.18)), 2500, 9000) * env(ns(0.18), 0.01, 0.05) * 0.3, 0, 1.0); put(y, chirp(700, 1600, 0.12, 0.08), 0, 1.0)
    S_["zip"] = y
    # warp: a rising hyperspace sweep and a deep boom
    n = ns(2.4); y = np.zeros(n)
    put(y, chirp(120, 1800, 1.0, 0.3), 0, 1.0); put(y, bp(nz(ns(1.1)), 600, 9000) * env(ns(1.1), 0.7, 0.2) * 0.35, 0, 1.0)
    put(y, thump(55, 1.0, 0.8), 0.95, 1.0); put(y, lp(nz(ns(1.0)), 900) * env(ns(1.0), 0.002, 0.4) * 0.4, 0.95, 1.0)
    S_["warp"] = y
    # rain: a twinkly cascade
    n = ns(2.0); y = np.zeros(n)
    for i in range(14): put(y, glassy(hz(84 + (i * 5) % 19), 0.5, 0.18), i * 0.08, 0.13)
    S_["rain"] = y
    # chain: chain links and a lock
    n = ns(1.0); y = np.zeros(n)
    for i in range(4): put(y, glassy(1800 + i * 120, 0.2, 0.04, 1.6), i * 0.06, 0.18)
    put(y, thump(200, 0.12, 0.45), 0.3, 1.0); put(y, i_bell(81, 0.6), 0.32, 0.15)
    S_["chain"] = y
    # over: a power-up rising arp
    n = ns(1.4); y = np.zeros(n)
    for i, m in enumerate((60, 64, 67, 72, 76, 79, 84)): put(y, mono(i_synthpluck(m + 12, 0.3)), i * 0.05, 0.25)
    put(y, chirp(200, 1200, 0.5, 0.15), 0, 1.0)
    S_["over"] = y
    # storm: a rumble and a rush
    n = ns(2.0); y = np.zeros(n)
    put(y, lp(nz(ns(1.6)), 500) * env(ns(1.6), 0.2, 0.6) * 0.6, 0, 1.0); put(y, bp(nz(ns(1.2)), 900, 5000) * env(ns(1.2), 0.3, 0.4) * 0.3, 0.2, 1.0)
    S_["storm"] = y
    # buy: a soft coin cha-ching
    n = ns(0.8); y = np.zeros(n)
    put(y, glassy(hz(88), 0.5, 0.12), 0, 0.3); put(y, glassy(hz(95), 0.6, 0.22), 0.07, 0.3)
    S_["buy"] = y
    # clear: a bright sector fanfare
    n = ns(2.2); y = np.zeros(n)
    for i, m in enumerate((72, 76, 79, 84, 88)): put(y, i_celesta(m, 0.5), i * 0.07, 0.3)
    for m in (84, 88, 91, 96): put(y, i_bell(m, 1.2), 0.4, 0.11)
    S_["clear"] = y
    # fail: a falling music box
    n = ns(1.5); y = np.zeros(n)
    for i, m in enumerate((79, 76, 72, 67)): put(y, i_musicbox(m, 0.5), i * 0.17, 0.32)
    S_["fail"] = y
    # galaxy: a big galaxy-cleared fanfare
    n = ns(3.4); y = np.zeros(n)
    for i, m in enumerate((67, 72, 76, 79)): put(y, mono(i_trumpet(m, 0.16)), i * 0.12, 0.26)
    for m in (60, 64, 67, 72): put(y, mono(i_brass(m, 1.5, False, 3000.0)), 0.5, 0.11)
    for i, m in enumerate((84, 88, 91, 96, 100)): put(y, i_bell(m, 1.6), 0.6 + i * 0.05, 0.11)
    S_["galaxy"] = y
    # combo: a quick rising sparkle
    n = ns(0.9); y = np.zeros(n)
    for i, m in enumerate((84, 88, 91, 96)): put(y, glassy(hz(m), 0.4, 0.14), i * 0.045, 0.22)
    S_["combo"] = y
    # open: a soft rising chime
    n = ns(1.2); y = np.zeros(n)
    put(y, chirp(300, 1500, 0.4, 0.12), 0, 1.0)
    for i, m in enumerate((79, 84, 88, 91)): put(y, i_celesta(m, 0.6), 0.15 + i * 0.07, 0.17)
    S_["open"] = y
    for k_, y in S_.items():
        write_wav(f"sfx_twinkle_{k_}", st2(fade(np.asarray(y, dtype=np.float64), 0.0005, 0.02)), peak=0.85)
        print("sfx", k_, flush=True)


if __name__ == "__main__":
    import time
    t0 = time.time()
    sfx()
    run_music()
    mf = os.path.join(OUT, "manifest_twinkle.json")
    with open(mf, "w") as fh: json.dump(META, fh, indent=1)
    print("done in %.1fs" % (time.time() - t0))
