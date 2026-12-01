"""Neon Ace Hold'em sound pack — all original, all synthesized (numpy + scipy). It reuses the instrument and mixing
studio of scripts/gen_gin_audio.py and the rhythm section of scripts/gen_spades_audio.py (both exec-sliced up to their
tracks), adds a Las Vegas lounge kit (strings, synth lead and arpeggio, surf guitar, timbales, cowbell, guiro, bongos,
toms) and composes a neon casino world, different from the Gin lounge jazz, the Spider chamber music and the Spades
soul club:
  lobby    — exotica lounge: vibes, bongos, strings, upright bass (calm)
  exotica  — an exotica cocktail tune: vibes and flute over bongos and piano
  chacha   — a cha-cha-chá: piano montuno, guiro, cowbell, flute and strings
  mambo    — a fast mambo: brass section, piano montuno, congas and timbales
  synth    — neon synthwave: arpeggios, gated drums, saw bass and a synth lead
  bigband  — a big-band swing shout: brass and saxes, walking bass, ride cymbal
  spy      — a surf-spy theme: twangy guitar, organ, a minor bass riff, brushes
  disco    — casino disco: four-on-the-floor, octave bass, string stabs, clavinet
  tension  — the final table (heads-up): low strings pulsing, toms, piano, a heartbeat
Every track is 75–120 s with a head, a solo or variation and a head out; the table rotates through them (see
src/holdem/sound.ts), so a long tournament never sounds like one loop.
Effects: shuffle, deal, flip, fold, check, chip, bet, allin, collect, win, bigwin, lose, turn, blinds, bust, champion,
out, click, coin, deny, hint, select, slide.

usage: python scripts/gen_holdem_audio.py <out-wav-dir> [--mp3 public/audio/arcade] [names...]
"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
_src = open(os.path.join(HERE, "gen_spades_audio.py"), encoding="utf-8").read()
exec(_src[: _src.index("\n# ---------------------------------------------------------------- the tracks")])
META = {"music": {}, "sfx": []}  # noqa: F811


def write_wav(name, y, peak=None):  # noqa: F811  (the studio names its music music_gin_*: this pack is music_holdem_*)
    if name.startswith("music_gin_"): name = "music_holdem_" + name[len("music_gin_"):]
    return _write_gin(name, y, peak)  # noqa: F821


# ---------------------------------------------------------------- extra instruments
@lru_cache(maxsize=None)  # noqa: F821
def strings(m, dur, vel=0.8):
    """a string section: detuned saws, vibrato, a soft bow"""
    f = midi(m); n = ns(dur + 0.4); t = tt(n); r = rng(f"str{m}")  # noqa: F821
    y = np.zeros(n)  # noqa: F821
    for k in range(3):
        v = 1 + 0.006 * np.sin(2 * np.pi * (5.2 + k * 0.4) * t + r.random() * 6) * np.clip((t - 0.15) / 0.3, 0, 1)  # noqa: F821
        y += saw_add(f * v * (1 + (k - 1) * 0.003), n, 7000)  # noqa: F821
    y = pk(lp(hp(y, 200), 3600), 1200, 3, 1.0)  # noqa: F821
    return y * attack(n, 0.09) * release(n, dur, 0.25) * 0.12 * (0.6 + 0.4 * vel)  # noqa: F821


@lru_cache(maxsize=None)  # noqa: F821
def synth(m, dur, vel=0.8, kind="lead"):
    """an analog-style synth: a saw lead with a filter sweep, a square arpeggio, or a fat saw bass"""
    f = midi(m); n = ns(dur + 0.15); t = tt(n)  # noqa: F821
    if kind == "arp":
        ph = 2 * np.pi * f * t  # noqa: F821
        y = np.sign(np.sin(ph)) * 0.5 + np.sin(ph) * 0.3  # noqa: F821
        y = lp(y, 2600 + 2600 * np.exp(-0.0))  # noqa: F821
        return y * np.exp(-t / 0.18) * release(n, dur, 0.04) * 0.13 * vel  # noqa: F821
    if kind == "bass":
        y = saw_add(f, n, 3000) + saw_add(f * 1.004, n, 3000) * 0.7  # noqa: F821
        y = lp(y, 900)  # noqa: F821
        return y * attack(n, 0.004) * (0.6 + 0.4 * np.exp(-t / 0.2)) * release(n, dur, 0.05) * 0.26 * vel  # noqa: F821
    v = 1 + 0.008 * np.sin(2 * np.pi * 5.5 * t) * np.clip((t - 0.2) / 0.3, 0, 1)  # noqa: F821
    y = saw_add(f * v, n, 8000) + saw_add(f * v * 1.005, n, 8000) * 0.8  # noqa: F821
    y = lp(y, 3200)  # noqa: F821
    return y * attack(n, 0.02) * release(n, dur, 0.12) * 0.16 * vel  # noqa: F821


@lru_cache(maxsize=None)  # noqa: F821
def surf(m, dur, vel=0.8):
    """a twangy surf guitar with tremolo"""
    f = midi(m); n = ns(dur + 0.4); t = tt(n)  # noqa: F821
    s = ks(f, dur + 0.4, 0.9975, 0.95, seed=m + 401, pick=0.1)  # noqa: F821
    s = pk(hp(s, 150), 2400, 6, 1.3)  # noqa: F821
    s *= 1 + 0.35 * np.sin(2 * np.pi * 7.5 * t)  # noqa: F821
    return s * release(n, dur, 0.15) * 0.34 * vel  # noqa: F821


@lru_cache(maxsize=None)  # noqa: F821
def cowbell():
    n = ns(0.3); t = tt(n)  # noqa: F821
    y = (np.sign(np.sin(2 * np.pi * 562 * t)) + np.sign(np.sin(2 * np.pi * 845 * t))) * 0.5  # noqa: F821
    return bp(y, 500, 3000) * np.exp(-t / 0.07) * 0.22  # noqa: F821


@lru_cache(maxsize=None)  # noqa: F821
def guiro(d=0.16):
    n = ns(d); t = tt(n)  # noqa: F821
    scrape = (np.sin(2 * np.pi * 38 * t) > 0.6).astype(float)  # noqa: F821
    return bp(nz(n, rng("gui")), 2500, 7000) * (0.4 + scrape) * np.sin(np.pi * t / d) * 0.22  # noqa: F821


@lru_cache(maxsize=None)  # noqa: F821
def timbale(hi=True):
    n = ns(0.3); t = tt(n); f = 620 if hi else 420  # noqa: F821
    y = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.12) + bp(nz(n, rng("tim")), 2000, 7000) * np.exp(-t / 0.03) * 0.5  # noqa: F821
    return y * 0.32


@lru_cache(maxsize=None)  # noqa: F821
def bongo(hi=True):
    n = ns(0.2); t = tt(n); f0 = 420 if hi else 300  # noqa: F821
    f = f0 * (1 + 0.1 * np.exp(-t / 0.015))  # noqa: F821
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.07) + bp(nz(n, rng("bgo")), 1800, 5000) * np.exp(-t / 0.005) * 0.3) * 0.36  # noqa: F821


@lru_cache(maxsize=None)  # noqa: F821
def tom(f0=110):
    n = ns(0.6); t = tt(n)  # noqa: F821
    f = f0 * (1 + 0.5 * np.exp(-t / 0.04))  # noqa: F821
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.25) + lp(nz(n, rng(f"tom{f0}")), 900) * np.exp(-t / 0.02) * 0.4) * 0.5  # noqa: F821


@lru_cache(maxsize=None)  # noqa: F821
def gated():
    """an 80s gated snare: a big burst of reverb noise, cut short"""
    n = ns(0.32); t = tt(n); r = rng("gate")  # noqa: F821
    y = bp(nz(n, r), 900, 8000) * (t < 0.24) * (1 - t / 0.32) + np.sin(2 * np.pi * 190 * t) * np.exp(-t / 0.04) * 0.6  # noqa: F821
    return y * 0.45


def montuno(S, ch, bars, inst=piano, lo=60, g=0.42, pan=0.2, vel=0.7):  # noqa: F821
    """a piano montuno: the chord broken into a syncopated two-bar pattern, octaves doubled"""
    pat = [0, 0.5, 1.5, 2, 2.5, 3.5]
    for b, bt, c, ln in ch:
        if b >= bars: break
        tn = sorted(near(pc, lo + 4, lo, lo + 12) for pc in tones(c))  # noqa: F821
        for k, off in enumerate(pat):
            if off >= ln: continue
            m = tn[(k + b) % len(tn)]
            for mm in (m, m + 12): S.put("music", inst(int(mm), round(0.3 * S.beat, 3), vel), S.T(b, bt + off), g * 0.6, pan, 0.2)


def tumbao(S, ch, bars, inst=bass, lo=33, hi=50, g=0.9):  # noqa: F821
    """the Latin bass: the fifth on the 'and' of 2, the root on 4 (anticipating the next chord)"""
    for idx, (b, bt, c, ln) in enumerate(ch):
        if b >= bars: break
        root = near(chord(c)[0], 40, lo, hi)  # noqa: F821
        nxt = near(chord(ch[(idx + 1) % len(ch)][2])[0], root, lo, hi)  # noqa: F821
        S.put("bass", inst(int(root + 7 if root + 7 <= hi else root - 5), round(1.2 * S.beat, 3), 0.85), S.T(b, bt + 1.5), g, 0, 0.06)
        if ln >= 4: S.put("bass", inst(int(nxt), round(0.9 * S.beat, 3), 0.85), S.T(b, bt + 3), g, 0, 0.06)
        else: S.put("bass", inst(int(root), round(0.4 * S.beat, 3), 0.8), S.T(b, bt), g * 0.8, 0, 0.06)


def latin_perc(S, bars, conga_g=0.4, cow=True, guiro_on=False, timb=False, clave=True):
    for b in range(bars):
        for bt, hi in ((0.5, True), (1.5, False), (2, True), (2.5, True), (3.5, False)): S.put("drums", conga(hi), S.T(b, bt), conga_g, -0.3, 0.06)  # noqa: F821
        if cow:
            for k in range(4): S.put("drums", cowbell(), S.T(b, k), 0.42 if k % 2 == 0 else 0.3, 0.35, 0.06)
        if guiro_on:
            for k in range(4): S.put("drums", guiro(0.14 if k % 2 else 0.22), S.T(b, k), 0.5, -0.4, 0.05)
        if clave:
            for bt in ((0, 1.5, 3) if b % 2 == 0 else (1, 2)): S.put("drums", rim(), S.T(b, bt), 0.35, 0.15, 0.1)  # noqa: F821
        if timb and b % 4 == 3:
            for i, bt in enumerate((3, 3.25, 3.5, 3.75)): S.put("drums", timbale(i % 2 == 0), S.T(b, bt), 0.4, 0.3, 0.12)
        S.put("drums", kick(0.6), S.T(b, 0), 0.45, 0, 0); S.put("drums", kick(0.5), S.T(b, 2), 0.35, 0, 0)  # noqa: F821


def out_head(S, head, form, extra_seed, line_args, inst, kw=None, g=0.5, pan=0.1, vel=0.85, lo=64, hi=84, dens=0.55, at=2):
    """the head again at chorus `at`, with a new ending"""
    out = [(b + at * form, bt, m, d) for b, bt, m, d in head if b < form - 4] + [(b + at * form, bt, m, d) for b, bt, m, d in melody(S, line_args, form - 4, 4, extra_seed, dens, lo, hi)]  # noqa: F821
    play_line(S, out, inst, g, pan, 0.26, vel, kw)  # noqa: F821


# ---------------------------------------------------------------- the tracks
def t_lobby():
    form = ["Cmaj7", "Am9", "Dm9", "G13", "Em7", "A7b9", "Dm9", "G7sus"]
    bars = 4 * len(form)
    S = Song("lobby_calm", 84, bars, 4, 0.0, 2.2, 3.0)  # noqa: F821
    ch = chart(tile(form, bars), 4)  # noqa: F821
    for b, bt, c, ln in ch:
        for k, m in enumerate(voicing(c, 55, 72)): S.put("music", strings(int(m), round(ln * S.beat, 3), 0.6), S.T(b, bt), 0.5, -0.3 + k * 0.2, 0.35)  # noqa: F821
        root = near(chord(c)[0], 38, 31, 45)  # noqa: F821
        S.put("bass", bass(int(root), round(1.5 * S.beat, 3), 0.7), S.T(b, bt), 0.8, 0, 0.08)  # noqa: F821
        S.put("bass", bass(int(root + 7), round(1.2 * S.beat, 3), 0.6), S.T(b, bt + 2.5), 0.6, 0, 0.08)  # noqa: F821
    for b in range(bars):
        for bt, hi in ((0, False), (1.5, True), (2, False), (3, True), (3.5, True)): S.put("drums", bongo(hi), S.T(b, bt), 0.35, -0.35, 0.1)
        for k in range(8): S.put("drums", shaker(), S.T(b, k / 2), 0.14 if k % 2 else 0.1, 0.3, 0.03)  # noqa: F821
    for i, rep in enumerate((0, 8, 16, 24)):
        line = melody(S, chart(form, 4), 0, 8, 12100 + i * 7, 0.42, 67, 86, longs=True)  # noqa: F821
        play_line(S, [(b + rep, bt, m, d) for b, bt, m, d in line], vibes if i % 2 == 0 else horn, 0.5, 0.15, 0.36, 0.62, {} if i % 2 == 0 else {"kind": "flute"})  # noqa: F821
    S.render(-20.5)


def t_exotica():
    form = ["Ebmaj7", "Cm9", "Fm9", "Bb13", "Gm7", "C7b9", "Fm9", "Bb7sus", "Abmaj7", "Db9", "Gm7", "C7b9", "Fm9", "Bb13", "Ebmaj7", "Bb7sus"]
    bars = 3 * len(form)
    S = Song("exotica_action", 104, bars, 4, 0.58, 1.6, 2.4)  # noqa: F821
    ch = chart(tile(form, bars), 4)  # noqa: F821
    walk(S, ch, bars, bass, 28, 50, 0.9, two=True)  # noqa: F821
    comp(S, ch, bars, piano, 0.45, "charleston", 52, 69, -0.25, 0.22, 0.6)  # noqa: F821
    for b in range(bars):
        for bt, hi in ((0, False), (0.5, True), (1.5, True), (2, False), (3, True), (3.5, True)): S.put("drums", bongo(hi), S.T(b, bt), 0.38, -0.35, 0.08)
        for k in range(8): S.put("drums", shaker(), S.T(b, k / 2), 0.2 if k % 2 else 0.14, 0.35, 0.03)  # noqa: F821
        if b % 8 == 7: S.put("drums", bell(True), S.T(b, 3.5), 0.4, 0.4, 0.3)
    for b, bt, c, ln in ch:
        if b < bars: [S.put("music", strings(int(m), round(ln * S.beat, 3), 0.5), S.T(b, bt), 0.28, 0.25, 0.3) for m in voicing(c, 60, 76)]  # noqa: F821
    head_and_solo(S, chart(form, 4), len(form), vibes, {}, horn, {"kind": "flute"}, 12201, 0.55, 0.5, 66, 86, 0.55, vibes, {}, False, 64, 88)  # noqa: F821
    S.render(-19.0)


def t_chacha():
    form = ["Am", "Am", "Dm", "E7", "Am", "F", "Dm", "E7", "C", "G", "Am", "E7", "F", "G7", "C", "E7"]
    bars = 3 * len(form)
    S = Song("chacha_action", 116, bars, 4, 0.0, 1.3, 2.2)  # noqa: F821
    ch = chart(tile(form, bars), 4)  # noqa: F821
    montuno(S, ch, bars, piano, 60, 0.42, 0.2, 0.7)  # noqa: F821
    tumbao(S, ch, bars, bass, 33, 50, 0.9)  # noqa: F821
    latin_perc(S, bars, 0.36, cow=True, guiro_on=True, timb=True)
    head = melody(S, chart(form, 4), 0, len(form), 12301, 0.6, 67, 86)  # noqa: F821
    play_line(S, head, horn, 0.5, 0.1, 0.25, 0.85, {"kind": "flute"})  # noqa: F821
    play_line(S, [(b + len(form), bt, m - 12, d) for b, bt, m, d in head], strings, 0.75, -0.15, 0.3, 0.8)  # noqa: F821
    play_line(S, [(b + len(form), bt, m, d) for b, bt, m, d in solo(S, chart(form, 4), len(form), len(form), 12302, 64, 86) if b % 2 == 1], vibes, 0.35, 0.25, 0.25, 0.7)  # noqa: F821
    out_head(S, head, len(form), 12303, chart(form, 4), horn, {"kind": "flute"}, 0.5, 0.1, 0.85, 67, 86, 0.6)
    S.render(-18.5)


def t_mambo():
    form = ["Cm", "Fm", "G7", "Cm", "Cm", "Ab", "G7", "G7", "Fm", "Bb7", "Ebmaj7", "Abmaj7", "Dm7b5", "G7b9", "Cm", "G7"]
    bars = 3 * len(form)
    S = Song("mambo_action", 176, bars, 4, 0.0, 1.0, 1.8)  # noqa: F821
    ch = chart(tile(form, bars), 4)  # noqa: F821
    montuno(S, ch, bars, piano, 60, 0.45, 0.25, 0.75)  # noqa: F821
    tumbao(S, ch, bars, bass, 31, 48, 0.95)  # noqa: F821
    latin_perc(S, bars, 0.42, cow=True, guiro_on=False, timb=True)
    # the brass: stabs on the off-beats of the second bar of every pair, the sax section answering
    stabs(S, ch, bars, trumpet, [(1.5, 0.25), (2.5, 0.35)], 64, 79, 0.42, 0.15, 0.18, 0.95, every=2)  # noqa: F821
    head = melody(S, chart(form, 4), 0, len(form), 12401, 0.62, 65, 84)  # noqa: F821
    play_line(S, head, trumpet, 0.42, 0.12, 0.22, 0.9)  # noqa: F821
    play_line(S, [(b, bt, m - 12, d) for b, bt, m, d in head], horn, 0.36, -0.12, 0.22, 0.85, {"kind": "sax"})  # noqa: F821
    play_line(S, solo(S, chart(form, 4), len(form), len(form), 12402, 60, 84), piano, 0.55, -0.1, 0.2, 0.85)  # noqa: F821
    out = [(b + 2 * len(form), bt, m, d) for b, bt, m, d in head]
    play_line(S, out, trumpet, 0.42, 0.12, 0.22, 0.9)  # noqa: F821
    play_line(S, [(b, bt, m - 12, d) for b, bt, m, d in out], horn, 0.36, -0.12, 0.22, 0.85, {"kind": "sax"})  # noqa: F821
    S.render(-18.5)


def t_synth():
    form = ["Am", "F", "C", "G", "Am", "F", "C", "E", "F", "G", "Em", "Am", "F", "G", "Asus4", "A"]
    form = [c.replace("Asus4", "A7sus") for c in form]
    bars = 3 * len(form)
    S = Song("synth_action", 104, bars, 4, 0.0, 1.8, 2.6)  # noqa: F821
    ch = chart(tile(form, bars), 4)  # noqa: F821
    for b in range(bars):
        for k in range(4): S.put("drums", kick(1.0), S.T(b, k), 0.8, 0, 0)  # noqa: F821
        for k in (1, 3): S.put("drums", gated(), S.T(b, k), 0.7, 0, 0.45)
        for k in range(8): S.put("drums", hat(False, k), S.T(b, k / 2 + 0.25 if k % 2 else k / 2), 0.16, 0.3, 0.05)  # noqa: F821
        if b % 8 == 7:
            for i, bt in enumerate((2, 2.5, 3, 3.5)): S.put("drums", tom(150 - i * 22), S.T(b, bt), 0.5, -0.4 + i * 0.25, 0.3)
    for b, bt, c, ln in ch:
        if b >= bars: break
        tn = sorted(near(pc, 64, 57, 72) for pc in tones(c))  # noqa: F821
        seq = [tn[0], tn[1], tn[2], tn[0] + 12, tn[2], tn[1]]
        for k in range(int(ln * 4)): S.put("music", synth(int(seq[k % len(seq)]), round(0.24 * S.beat, 3), 0.8, "arp"), S.T(b, bt + k / 4), 0.5, 0.3 * (1 if k % 2 else -1), 0.3)
        root = near(chord(c)[0], 36, 28, 44)  # noqa: F821
        for k in range(int(ln * 2)): S.put("bass", synth(int(root + (12 if k % 2 else 0)), round(0.45 * S.beat, 3), 0.85, "bass"), S.T(b, bt + k / 2), 0.8, 0, 0.05)
        for k, m in enumerate(voicing(c, 55, 72)): S.put("music", pad(int(m), round(ln * S.beat, 3), 0.8), S.T(b, bt), 0.45, -0.3 + k * 0.2, 0.4)  # noqa: F821
    head = melody(S, chart(form, 4), 0, len(form), 12501, 0.5, 64, 83, longs=True)  # noqa: F821
    play_line(S, head, synth, 0.55, 0.05, 0.35, 0.85, {"kind": "lead"})  # noqa: F821
    play_line(S, solo(S, chart(form, 4), len(form), len(form), 12502, 64, 86), synth, 0.45, -0.1, 0.35, 0.8, {"kind": "lead"})  # noqa: F821
    out_head(S, head, len(form), 12503, chart(form, 4), synth, {"kind": "lead"}, 0.55, 0.05, 0.85, 64, 83, 0.5)
    S.render(-18.5)


def t_bigband():
    A = ["Bb6", "G7", "Cm7", "F7", "Dm7", "G7", "Cm7 F7", "Bb6"]
    B = ["F7", "F7", "Bb6", "Bb6", "Eb6", "E7", "Bb6 G7", "Cm7 F7"]
    form = A + B
    form = [x.replace("Bb6", "Bb6").replace("Eb6", "Eb6") for x in form]
    bars = 3 * len(form)
    S = Song("bigband_action", 152, bars, 4, 0.64, 1.3, 2.2)  # noqa: F821
    ch = chart(tile(form, bars), 4)  # noqa: F821
    walk(S, ch, bars, bass, 28, 50, 1.0)  # noqa: F821
    kit_swing(S, bars, 0.26, False)  # noqa: F821
    comp(S, ch, bars, piano, 0.4, "charleston", 52, 68, 0.25, 0.18, 0.65)  # noqa: F821
    # the shout: the brass hits on 2 and 4 in the last chorus, the saxes play the head
    head = melody(S, chart(form, 4), 0, len(form), 12601, 0.6, 62, 79)  # noqa: F821
    for b, bt, m, d in head:
        for iv, g in ((0, 0.42), (-3, 0.3), (-7, 0.28)): S.put("music", horn(int(m + iv), round(d * S.beat, 3), 0.85, "sax"), S.T(b, bt), g, -0.15 + iv * 0.02, 0.22)  # noqa: F821
    play_line(S, solo(S, chart(form, 4), len(form), len(form), 12602, 64, 86), trumpet, 0.45, 0.1, 0.22, 0.9)  # noqa: F821
    stabs(S, chart(tile(form, bars), 4), bars, trumpet, [(1, 0.25), (3, 0.25)], 64, 80, 0.35, 0.2, 0.2, 0.95)  # noqa: F821
    out = [(b + 2 * len(form), bt, m + 12, d) for b, bt, m, d in head if m + 12 <= 86]
    play_line(S, out, trumpet, 0.42, 0.1, 0.22, 0.95)  # noqa: F821
    for b, bt, m, d in head: S.put("music", horn(int(m), round(d * S.beat, 3), 0.85, "sax"), S.T(b + 2 * len(form), bt), 0.35, -0.15, 0.22)  # noqa: F821
    S.render(-18.5)


def t_spy():
    form = ["Em", "Em", "C", "B7", "Em", "Em", "Am", "B7", "C", "D", "Em", "Em", "Am", "B7", "Em", "B7"]
    bars = 3 * len(form)
    S = Song("spy_action", 124, bars, 4, 0.0, 1.8, 2.6)  # noqa: F821
    ch = chart(tile(form, bars), 4)  # noqa: F821
    for b, bt, c, ln in ch:
        if b >= bars: break
        root = near(chord(c)[0], 40, 33, 47)  # noqa: F821
        third = 3 if "m" in c and "maj" not in c else 4
        for off, iv in ((0, 0), (0.75, 0), (1.5, third + 4), (2, 7), (3, 12), (3.5, 7)):
            if off < ln: S.put("bass", bass(int(root + iv), round(0.4 * S.beat, 3), 0.85), S.T(b, bt + off), 0.9, 0, 0.06)  # noqa: F821
        for m in voicing(c, 52, 66): S.put("music", organ(int(m), round(ln * S.beat * 0.95, 3), 0.5), S.T(b, bt), 0.28, -0.3, 0.25)  # noqa: F821
    for b in range(bars):
        for k in range(4): S.put("drums", ride(), S.T(b, k), 0.16, 0.35, 0.05)  # noqa: F821
        for k in (1, 3): S.put("drums", snare(1.4), S.T(b, k), 0.42, -0.05, 0.25)
        S.put("drums", kick(0.7), S.T(b, 0), 0.6, 0, 0); S.put("drums", kick(0.6), S.T(b, 2.5), 0.45, 0, 0)  # noqa: F821
        if b % 4 == 3:
            for i, bt in enumerate((3, 3.5)): S.put("drums", tom(120 - i * 25), S.T(b, bt), 0.45, -0.3, 0.25)
    head = melody(S, chart(form, 4), 0, len(form), 12701, 0.55, 59, 79)  # noqa: F821
    play_line(S, head, surf, 0.62, 0.15, 0.35, 0.9)  # noqa: F821
    stabs(S, ch, bars, trumpet, [(3.5, 0.3)], 62, 76, 0.4, 0.15, 0.25, 0.9, every=4)  # noqa: F821
    play_line(S, solo(S, chart(form, 4), len(form), len(form), 12702, 60, 82), organ, 0.95, -0.15, 0.25, 0.85)  # noqa: F821
    out_head(S, head, len(form), 12703, chart(form, 4), surf, None, 0.62, 0.15, 0.9, 59, 79, 0.55)
    S.render(-18.5)


def t_disco():
    form = ["Dm9", "G13", "Dm9", "G13", "Bbmaj7", "A7", "Dm9", "A7sus", "Gm9", "C13", "Fmaj7", "Bbmaj7", "Em7b5", "A7b9", "Dm9", "A7sus"]
    bars = 3 * len(form)
    S = Song("disco_action", 118, bars, 4, 0.0, 1.3, 2.2)  # noqa: F821
    ch = chart(tile(form, bars), 4)  # noqa: F821
    for b in range(bars):
        for k in range(4):
            S.put("drums", kick(1.0), S.T(b, k), 0.82, 0, 0)  # noqa: F821
            S.put("drums", hat(True, k), S.T(b, k + 0.5), 0.28, 0.3, 0.05)
            S.put("drums", hat(False, k), S.T(b, k), 0.14, 0.3, 0.03)
        for k in (1, 3): S.put("drums", snare(), S.T(b, k), 0.55, -0.05, 0.12); S.put("drums", clap(), S.T(b, k), 0.35, 0.1, 0.15)
        for k in range(16):
            if k % 2: S.put("drums", tamb(k % 3), S.T(b, k / 4), 0.18, -0.35, 0.05)
    for b, bt, c, ln in ch:
        if b >= bars: break
        root = near(chord(c)[0], 38, 31, 45)  # noqa: F821
        for k in range(int(ln * 2)): S.put("bass", ebass(int(root + (12 if k % 2 else 0)), round(0.4 * S.beat, 3), 0.85, k % 2 == 1), S.T(b, bt + k / 2), 0.85, 0, 0.04)
    stabs(S, ch, bars, strings, [(0, 0.4), (1.5, 0.3), (2.5, 0.6)], 64, 80, 0.55, 0.2, 0.3, 0.85)  # noqa: F821
    stabs(S, ch, bars, clav, [(0.75, 0.15), (1.75, 0.15), (3.25, 0.15)], 55, 70, 0.32, -0.3, 0.1, 0.8)  # noqa: F821
    head = melody(S, chart(form, 4), 0, len(form), 12801, 0.55, 67, 86)  # noqa: F821
    play_line(S, head, strings, 0.95, 0.1, 0.3, 0.9)  # noqa: F821
    play_line(S, [(b, bt, m, d) for b, bt, m, d in head], vibes, 0.3, -0.2, 0.25, 0.7)  # noqa: F821
    play_line(S, solo(S, chart(form, 4), len(form), len(form), 12802, 62, 84), horn, 0.5, -0.1, 0.25, 0.85, {"kind": "sax"})  # noqa: F821
    out_head(S, head, len(form), 12803, chart(form, 4), trumpet, None, 0.42, 0.1, 0.9, 67, 86, 0.55)
    S.render(-18.5)


def t_tension():
    form = ["Dm", "Dm", "Bb", "A7", "Dm", "Gm", "A7", "A7", "Bb", "Gm", "Dm", "A7"]
    bars = 3 * len(form)
    S = Song("tension_action", 92, bars, 4, 0.0, 2.2, 3.0)  # noqa: F821
    ch = chart(tile(form, bars), 4)  # noqa: F821
    for b, bt, c, ln in ch:
        if b >= bars: break
        root = near(chord(c)[0], 38, 33, 45)  # noqa: F821
        for k in range(int(ln * 2)): S.put("music", strings(int(root + (7 if k % 4 == 3 else 0)), round(0.45 * S.beat, 3), 0.75 if k % 2 == 0 else 0.55), S.T(b, bt + k / 2), 0.9, -0.15, 0.3)
        S.put("bass", bass(int(root - 12 if root - 12 >= 26 else root), round(ln * S.beat * 0.9, 3), 0.8), S.T(b, bt), 0.7, 0, 0.1)  # noqa: F821
        for k, m in enumerate(voicing(c, 57, 72)): S.put("music", pad(int(m), round(ln * S.beat, 3), 0.7), S.T(b, bt), 0.4, -0.2 + k * 0.15, 0.4)  # noqa: F821
    for b in range(bars):
        S.put("drums", kick(0.9), S.T(b, 0), 0.7, 0, 0.05); S.put("drums", kick(0.6), S.T(b, 0.4), 0.45, 0, 0.05)  # noqa: F821
        if b % 2 == 1: S.put("drums", tom(95), S.T(b, 2), 0.5, 0.2, 0.35)
        if b % 4 == 3:
            for i, bt in enumerate((3, 3.25, 3.5, 3.75)): S.put("drums", tom(140 - i * 15), S.T(b, bt), 0.35 + 0.05 * i, -0.3 + 0.2 * i, 0.3)
        for k in range(8): S.put("drums", hat(False, k), S.T(b, k / 2), 0.08 if k % 2 else 0.12, 0.35, 0.05)
    for i, rep in enumerate(range(0, bars, 12)):
        line = melody(S, chart(form, 4), 0, 12, 12901 + i * 3, 0.32, 69, 86, longs=True)  # noqa: F821
        play_line(S, [(b + rep, bt, m, d) for b, bt, m, d in line if b + rep < bars], piano if i % 2 == 0 else strings, 0.5 if i % 2 == 0 else 0.8, 0.2, 0.4, 0.7)  # noqa: F821
    S.render(-19.0)


TRACKS = {"lobby": t_lobby, "exotica": t_exotica, "chacha": t_chacha, "mambo": t_mambo, "synth": t_synth, "bigband": t_bigband, "spy": t_spy, "disco": t_disco, "tension": t_tension}  # noqa: F811


# ---------------------------------------------------------------- effects
def sfx():  # noqa: F811
    out = {}

    def swish(d=0.08, lo=1500, hi=7000, g=0.5, seed=0, curve=2.0):
        n = ns(d); t = tt(n)  # noqa: F821
        e = (t / d) ** 0.4 * (1 - t / d) ** curve
        return bp(nz(n, rng(f"hsw{seed}")), lo, hi) * e * g  # noqa: F821

    def tick(f=2600, d=0.03, g=0.5, seed=0):
        n = ns(d); t = tt(n)  # noqa: F821
        return (bp(nz(n, rng(f"htk{seed}")), f * 0.6, f * 1.6) * np.exp(-t / 0.004) + np.sin(2 * np.pi * f * 0.45 * t) * np.exp(-t / 0.006) * 0.3) * g  # noqa: F821

    def felt(d=0.12, g=0.6, f=160, seed=0):
        n = ns(d); t = tt(n)  # noqa: F821
        return (lp(nz(n, rng(f"hft{seed}")), 900) * np.exp(-t / 0.014) * 0.9 + np.sin(2 * np.pi * f * t) * np.exp(-t / 0.022) * 0.45) * g  # noqa: F821

    def clack(seed=0, g=0.5, f=None):
        """one clay chip striking another: a short bright ring and a click"""
        r = rng(f"clk{seed}"); f = f or r.uniform(3300, 4600)  # noqa: F821
        n = ns(0.09); t = tt(n)  # noqa: F821
        y = (np.sin(2 * np.pi * f * t) + 0.55 * np.sin(2 * np.pi * f * 1.52 * t + 1) + 0.3 * np.sin(2 * np.pi * f * 2.31 * t)) * np.exp(-t / 0.011)  # noqa: F821
        y += bp(nz(n, r), 2500, 9000) * np.exp(-t / 0.003) * 0.7  # noqa: F821
        return y * g

    def chips(k, spread=0.09, g=0.5, seed=0):
        r = rng(f"chips{seed}")  # noqa: F821
        return [(clack(seed * 31 + i, g * r.uniform(0.6, 1.0)), float(np.sort(r.uniform(0, spread, k))[i]), 1.0) for i in range(k)]  # noqa: F821

    def mix(total, parts):
        y = np.zeros(ns(total))  # noqa: F821
        for x, at, g in parts:
            i = ns(at); k = min(len(x), len(y) - i)  # noqa: F821
            if k > 0: y[i:i + k] += x[:k] * g
        return y

    def run(notes, inst, gap, d, g, vel=0.8, at=0.0, **kw):
        return [(inst(m, d, vel, **kw), at + i * gap, g) for i, m in enumerate(notes)]

    # shuffle: a riffle then the bridge and a tap
    parts, tp = [], 0.0
    for i in range(46):
        tp += 0.026 - 0.011 * (i / 46)
        parts.append((tick(2400 + (i % 5) * 300, 0.02, 0.3, 60 + i), tp, 1.0))
    parts.append((swish(0.34, 900, 5200, 0.6, 1, 1.2), tp + 0.05, 1.0))
    parts.append((felt(0.12, 0.55, 200, 2), tp + 0.42, 1.0))
    out["shuffle"] = mix(tp + 0.7, parts)
    out["deal"] = mix(0.14, [(swish(0.05, 2200, 9000, 0.6, 3), 0, 1), (tick(3300, 0.02, 0.35, 4), 0.045, 1)])
    out["flip"] = mix(0.2, [(swish(0.05, 2000, 8500, 0.5, 5), 0, 1), (felt(0.1, 0.5, 190, 6), 0.045, 1), (tick(2800, 0.02, 0.35, 7), 0.05, 1)])
    out["fold"] = mix(0.3, [(swish(0.16, 900, 5000, 0.5, 8, 1.4), 0, 1), (felt(0.08, 0.25, 220, 9), 0.13, 1)])
    # check: two knuckle taps on the felt
    out["check"] = mix(0.35, [(felt(0.12, 0.9, 130, 10), 0, 1), (felt(0.12, 0.75, 125, 11), 0.13, 1)])
    out["chip"] = mix(0.3, chips(3, 0.08, 0.5, 1))
    out["bet"] = mix(0.5, [(swish(0.12, 600, 3500, 0.35, 12, 1.2), 0, 1)] + chips(6, 0.2, 0.5, 2))
    # all-in: a whole stack pushed over the felt, chips tumbling, and a low brass stab
    out["allin"] = mix(1.4, [(swish(0.35, 300, 2500, 0.6, 13, 1.0), 0, 1)] + [(x, at + 0.18, g) for x, at, g in chips(12, 0.3, 0.45, 3)]
                       + [(trumpet(m, 0.5, 0.95), 0.35, 0.3) for m in (50, 55, 58)] + [(tom(70), 0.35, 0.8)])  # noqa: F821
    out["collect"] = mix(0.6, [(swish(0.3, 500, 3500, 0.45, 14, 1.4), 0, 1)] + [(x, at + 0.15, g) for x, at, g in chips(7, 0.25, 0.35, 4)])
    out["win"] = mix(1.8, [(x, at, g) for x, at, g in chips(8, 0.35, 0.4, 5)] + run([72, 76, 79, 84], vibes, 0.08, 0.5, 0.45, 0.85, 0.15) + [(strings(m, 0.9, 0.7), 0.3, 0.5) for m in (60, 64, 67)])  # noqa: F821
    # a big pot: a cascade of chips and a jackpot of bells over a brass chord
    big = [(x, at, g) for x, at, g in chips(18, 0.6, 0.4, 6)]
    big += run([72, 76, 79, 84, 88, 91, 96], vibes, 0.07, 0.4, 0.45, 0.9, 0.2)  # noqa: F821
    big += [(trumpet(m, 1.2, 0.95), 0.7, 0.3) for m in (67, 72, 76, 79)] + [(strings(m, 1.4, 0.8), 0.7, 0.45) for m in (55, 60, 64)] + [(bell(True), 0.7 + k * 0.12, 0.5) for k in range(5)]  # noqa: F821
    out["bigwin"] = mix(3.0, big)
    out["lose"] = mix(1.4, run([67, 63, 60], vibes, 0.18, 0.5, 0.4, 0.6) + [(strings(m, 0.9, 0.5), 0.36, 0.35) for m in (51, 55, 60)])  # noqa: F821
    out["turn"] = mix(1.0, run([79, 84], vibes, 0.08, 0.3, 0.32, 0.7))  # noqa: F821
    out["blinds"] = mix(1.6, [(bell(True), 0, 0.6), (bell(False), 0.16, 0.55), (bell(True), 0.32, 0.6)] + [(strings(m, 0.7, 0.6), 0.32, 0.35) for m in (62, 66, 69)])
    out["bust"] = mix(1.6, [(trumpet(m, d, 0.8), at, 0.35) for m, at, d in ((60, 0, 0.2), (56, 0.24, 0.2), (53, 0.48, 0.6))] + [(tom(80), 0.48, 0.6)])  # noqa: F821
    # the champion: a full casino fanfare — drum roll, brass, strings, a jackpot of bells and chips
    ch = [(snare(0.6), i * 0.045, 0.18 + i * 0.012) for i in range(18)]
    ch += [(trumpet(m, 0.18, 0.95), 0.85 + k * 0.2, 0.3) for k in range(3) for m in (67, 72, 76)]
    ch += [(trumpet(m, 1.8, 0.95), 1.5, 0.32) for m in (72, 76, 79, 84)] + [(horn(m, 1.8, 0.9, "sax"), 1.5, 0.28) for m in (60, 64, 67)] + [(strings(m, 2.0, 0.9), 1.5, 0.5) for m in (48, 55, 60, 64)]  # noqa: F821
    ch += [(kick(1.0), 1.5, 0.8), (clap(), 1.5, 0.6), (ride(True), 1.5, 0.7)] + run([84, 88, 91, 96, 100], vibes, 0.07, 0.5, 0.4, 0.9, 1.6) + [(x, at + 1.6, g) for x, at, g in chips(14, 0.7, 0.35, 7)]  # noqa: F821
    out["champion"] = mix(4.4, ch)
    out["out"] = mix(2.6, [(horn(m, d, 0.85, "harmon"), at, 0.45) for m, at, d in ((62, 0, 0.3), (61, 0.34, 0.3), (60, 0.68, 0.3), (59, 1.02, 1.0))] + [(strings(m, 1.4, 0.5), 1.0, 0.3) for m in (47, 50, 54)])  # noqa: F821
    out["click"] = mix(0.1, [(tick(2200, 0.03, 0.4, 70), 0, 1), (clack(71, 0.12), 0, 1)])
    out["coin"] = mix(1.6, run([88, 95], vibes, 0.08, 0.25, 0.55, 0.9) + [(bell(True), 0, 0.5)])  # noqa: F821
    out["deny"] = mix(0.35, [(felt(0.2, 0.7, 100, 72), 0, 1), (bass(33, 0.12, 0.7), 0, 0.5)])  # noqa: F821
    out["hint"] = mix(1.6, run([79, 83, 86], vibes, 0.08, 0.3, 0.45, 0.8))  # noqa: F821
    out["select"] = mix(0.08, [(tick(3500, 0.03, 0.32, 73), 0, 1)])
    out["slide"] = mix(0.08, [(clack(74, 0.18, 3800), 0, 1)])
    for k, y in out.items():
        y = fade(np.asarray(y, dtype=np.float64), 0.0005, 0.03)  # noqa: F821
        write_wav(f"sfx_holdem_{k}", np.stack([y, y]), peak=0.85 if k not in ("select", "click", "deal", "chip", "check", "fold", "turn", "slide", "flip") else 0.62)  # noqa: F821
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
        v["name"] = "music_holdem_" + k
    with open(os.path.join(OUT, "manifest_holdem.json"), "w") as fh: json.dump(META, fh, indent=1)  # noqa: F821
    for k, v in META["music"].items(): print(f'  "a:holdem_{k}": {{ loop: {v["loop"]} }},')
    print("done in %.1fs" % (time.time() - t0))
