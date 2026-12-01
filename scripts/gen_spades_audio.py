"""Spades Night sound pack — all original, all synthesized (numpy + scipy). It reuses the instrument and mixing studio
of scripts/gen_gin_audio.py (exec-sliced up to its tracks), adds a funk/soul rhythm section (clavinet, electric guitar,
electric bass, brass, hats, claps, tambourine, congas, a bell) and composes a late-night card-club world, different
from the Gin lounge jazz and the Spider chamber music:
  lobby    — a slow soul ballad: Rhodes, soft kit, electric bass, vibes tune (calm)
  soul     — a 16th-note soul groove: Rhodes, horn section head, organ pad, sax solo
  porch    — a back-porch acoustic blues shuffle: strummed guitar, harmonica, brushes, upright bass
  groove   — jukebox funk: clavinet riff, chicken-scratch guitar, popping bass, brass stabs, organ solo
  motown   — a 60s soul stomp: four-beat snare and tambourine, melodic bass, piano, vibes and strings
  highlife — West African highlife: interlocking guitars, bell and congas, sax head, guitar solo
  organ    — a 12/8 gospel-soul ballad: organ, piano triplets, tenor sax
  acid     — acid jazz: breakbeat, upright bass, Rhodes, flute head, vibes solo
Every track is 80–120 s with a head, a solo chorus and a varied head out, and the table rotates through them (see
src/spades/sound.ts), so a long evening never sounds like one loop.
Effects: shuffle, deal, pick, play, trump, broken, collect, bid, nil, nilmade, nilfail, made, set, bagpen, win, lose,
match, matchlose, click, coin, deny, hint, select, turn, swap.

usage: python scripts/gen_spades_audio.py <out-wav-dir> [--mp3 public/audio/arcade] [names...]
"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
_src = open(os.path.join(HERE, "gen_gin_audio.py"), encoding="utf-8").read()
exec(_src[: _src.index("\ndef t_smoky():")])
META = {"music": {}, "sfx": []}  # noqa: F811
_write_gin = write_wav  # noqa: F821


def write_wav(name, y, peak=None):  # noqa: F811  (the studio names its music music_gin_*: this pack is music_spades_*)
    if name.startswith("music_gin_"): name = "music_spades_" + name[len("music_gin_"):]
    return _write_gin(name, y, peak)


# ---------------------------------------------------------------- extra instruments
@lru_cache(maxsize=None)  # noqa: F821
def clav(m, dur, vel=0.8):
    """a clavinet: a bright, short plucked string through a nasal filter"""
    f = midi(m); n = ns(dur + 0.08)  # noqa: F821
    s = ks(f, dur + 0.08, 0.9955, 0.97, seed=m + 101, pick=0.07)  # noqa: F821
    s = pk(pk(hp(s, 180), 1400, 7, 1.6), 3200, 4, 1.2)  # noqa: F821
    return s * release(n, dur, 0.03) * 0.3 * (0.55 + 0.45 * vel)  # noqa: F821


@lru_cache(maxsize=None)  # noqa: F821
def egtr(m, dur, vel=0.8, mute=False):
    """a clean electric guitar (mute = a palm-muted 'chicken scratch')"""
    f = midi(m); d = 0.07 if mute else dur; n = ns(d + 0.25); t = tt(n)  # noqa: F821
    s = ks(f, d + 0.25, 0.996 if not mute else 0.95, 0.8, seed=m + 211, pick=0.2)  # noqa: F821
    s = lp(pk(s, 1800, 5, 1.0), 4200)  # noqa: F821
    s *= 1 + 0.06 * np.sin(2 * np.pi * 5.5 * t)  # noqa: F821
    if mute: s = s * np.exp(-t / 0.025) + bp(nz(n, rng(f"scr{m}")), 1200, 4200) * np.exp(-t / 0.012) * 0.25  # noqa: F821
    return s * release(n, d, 0.06) * 0.34 * vel  # noqa: F821


@lru_cache(maxsize=None)  # noqa: F821
def ebass(m, dur, vel=0.8, pop=False):
    """a fingered (or popped) electric bass"""
    f = midi(m); n = ns(dur + 0.12); t = tt(n)  # noqa: F821
    y = saw_add(f, n, 2600) * 0.5 + np.sin(2 * np.pi * f * t) * 0.9  # noqa: F821
    y = lp(y, 1500 if pop else 800)  # noqa: F821
    y *= 0.55 + 0.45 * np.exp(-t / (0.12 if pop else 0.35))
    if pop:
        k = min(n, ns(0.03)); y[:k] += np.sin(2 * np.pi * f * 4 * tt(k)) * np.exp(-tt(k) / 0.008) * 0.4  # noqa: F821
    th = lp(nz(ns(0.02), rng(f"eb{m}")), 500) * np.exp(-tt(ns(0.02)) / 0.006) * 0.4  # noqa: F821
    k = min(n, len(th)); y[:k] += th[:k]
    return y * attack(n, 0.004) * release(n, dur, 0.05) * 0.4 * vel  # noqa: F821


@lru_cache(maxsize=None)  # noqa: F821
def trumpet(m, dur, vel=0.8):
    f = midi(m); n = ns(dur + 0.12); t = tt(n)  # noqa: F821
    v = 1 + 0.005 * np.sin(2 * np.pi * 5.6 * t) * np.clip((t - 0.2) / 0.3, 0, 1)
    fv = f * v * (1 - 0.01 * np.exp(-t / 0.04))
    src = saw_add(fv, n, 9000)  # noqa: F821
    y = pk(pk(lp(src, 1800 + 3200 * vel), 1250, 6, 1.1), 2700, 3, 1.4)  # noqa: F821
    br = bp(nz(n, rng(f"tp{m}")), 2000, 6000) * 0.02  # noqa: F821
    return (y + br) * attack(n, 0.025) * release(n, dur, 0.07) * 0.34 * (0.5 + 0.5 * vel)  # noqa: F821


@lru_cache(maxsize=None)  # noqa: F821
def harmonica(m, dur, vel=0.8):
    f = midi(m); n = ns(dur + 0.12); t = tt(n)  # noqa: F821
    v = 1 + 0.01 * np.sin(2 * np.pi * 6.2 * t) * np.clip((t - 0.15) / 0.2, 0, 1)
    ph = 2 * np.pi * np.cumsum(f * v * (1 - 0.02 * np.exp(-t / 0.05))) / SR  # noqa: F821
    y = np.zeros(n); k = 1
    while k * f < 7000: y += np.sin(k * ph) * (1 / k if k % 2 else 0.6 / k); k += 1
    y = pk(bp(y, 500, 4200), 1600, 5, 1.2)  # noqa: F821
    br = bp(nz(n, rng(f"hm{m}")), 1500, 6000) * 0.05 * (1 + np.exp(-t / 0.05))  # noqa: F821
    return (y * 0.35 + br) * attack(n, 0.03) * release(n, dur, 0.08) * (0.55 + 0.45 * vel)  # noqa: F821


@lru_cache(maxsize=None)  # noqa: F821
def steel(m, dur, vel=0.8):
    """a steel-string acoustic guitar"""
    f = midi(m); n = ns(dur + 0.8)  # noqa: F821
    s = ks(f, dur + 0.8, 0.9975, 0.85, seed=m + 307, pick=0.14)  # noqa: F821
    s = pk(lp(s, 7000), 2600, 3, 1.0)  # noqa: F821
    return s * release(n, dur + 0.3, 0.2) * 0.32 * vel  # noqa: F821


# drums
@lru_cache(maxsize=None)  # noqa: F821
def hat(open_=False, seed=0):
    d = 0.32 if open_ else 0.06; n = ns(d); t = tt(n); r = rng(f"hat{seed}{open_}")  # noqa: F821
    fr = [3150, 4430, 5280, 6110, 7370, 8240]
    y = sum(np.sign(np.sin(2 * np.pi * x * t + r.random() * 6)) for x in fr) / 6
    y = hp(y * 0.6 + nz(n, r) * 0.5, 7000) * np.exp(-t / (0.11 if open_ else 0.014))  # noqa: F821
    return y * 0.3


@lru_cache(maxsize=None)  # noqa: F821
def snare(tight=1.0):
    n = ns(0.28); t = tt(n); r = rng("snr")  # noqa: F821
    body = np.sin(2 * np.pi * np.cumsum(205 + 60 * np.exp(-t / 0.01)) / SR) * np.exp(-t / 0.045)  # noqa: F821
    wires = bp(nz(n, r), 1800, 8500) * np.exp(-t / (0.09 * tight))  # noqa: F821
    return (body * 0.55 + wires * 0.6) * 0.55


@lru_cache(maxsize=None)  # noqa: F821
def ghost():
    n = ns(0.08); t = tt(n)  # noqa: F821
    return bp(nz(n, rng("gh")), 1500, 7000) * np.exp(-t / 0.018) * 0.16  # noqa: F821


@lru_cache(maxsize=None)  # noqa: F821
def clap():
    n = ns(0.4); t = tt(n); r = rng("clap"); y = np.zeros(n)  # noqa: F821
    for k, at in enumerate((0, 0.011, 0.023)):
        i = ns(at); m = n - i  # noqa: F821
        y[i:] += bp(nz(m, r), 900, 3200) * np.exp(-tt(m) / 0.008) * (0.8 + 0.1 * k)  # noqa: F821
    i = ns(0.031); m = n - i  # noqa: F821
    y[i:] += bp(nz(m, r), 800, 2800) * np.exp(-tt(m) / 0.11) * 0.7  # noqa: F821
    return y * 0.5


@lru_cache(maxsize=None)  # noqa: F821
def tamb(seed=0):
    n = ns(0.22); t = tt(n); r = rng(f"tmb{seed}"); y = np.zeros(n)  # noqa: F821
    for at in (0, 0.009, 0.02):
        i = ns(at); m = n - i  # noqa: F821
        jing = sum(np.sin(2 * np.pi * x * tt(m) + r.random() * 6) for x in (5400, 7100, 8900, 10300)) / 4  # noqa: F821
        y[i:] += (jing * 0.6 + hp(nz(m, r), 6000) * 0.6) * np.exp(-tt(m) / 0.05)  # noqa: F821
    return y * 0.22


@lru_cache(maxsize=None)  # noqa: F821
def bell(hi=True):
    n = ns(0.5); t = tt(n); f = 1180 if hi else 820  # noqa: F821
    y = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.16) + 0.5 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t / 0.05)
    return y * 0.2


# ---------------------------------------------------------------- grooves
def kit16(S, bars, kicks=(0, 2.5), snares=(1, 3), hat_g=0.32, opens=(3.5,), ghosts=True, claps=False, tambs=False, fill_every=8):
    r = S.r
    for b in range(bars):
        for k in range(S.beats * 4):
            bt = k / 4
            if any(abs(bt - o) < 1e-6 for o in opens): S.put("drums", hat(True, b % 3), S.T(b, bt), hat_g * 0.9, 0.3, 0.04)
            else: S.put("drums", hat(False, k % 4), S.T(b, bt), hat_g * (1.0 if k % 2 == 0 else 0.55) * (1.15 if k % 4 == 0 else 1), 0.3, 0.02, 0.003)
        for k in kicks: S.put("drums", kick(0.9), S.T(b, k), 0.85, 0, 0)  # noqa: F821
        for k in snares:
            S.put("drums", snare(), S.T(b, k), 0.62, -0.05, 0.12)
            if claps: S.put("drums", clap(), S.T(b, k) + 0.004, 0.5, 0.15, 0.2)
        if ghosts:
            for k in (0.75, 1.75, 2.25, 3.75):
                if r.random() < 0.55: S.put("drums", ghost(), S.T(b, k), 1.0, -0.1, 0.05)
        if tambs:
            for k in range(S.beats * 2): S.put("drums", tamb(k % 3), S.T(b, k / 2), 0.5 if k % 2 else 0.32, -0.35, 0.06)
        if fill_every and b % fill_every == fill_every - 1:
            for i, k in enumerate((3, 3.25, 3.5, 3.75)): S.put("drums", snare(0.7), S.T(b, k), 0.3 + 0.07 * i, -0.2 + 0.12 * i, 0.12)


def bass_pattern(S, ch, bars, pattern, inst=ebass, lo=33, hi=52, g=0.85, approach=True):
    """a repeating bass figure per chord: pattern = [(beat, interval from the root, length in beats, pop)]"""
    for idx, (b, bt, c, ln) in enumerate(ch):
        if b >= bars: break
        root = near(chord(c)[0], 40, lo, hi)  # noqa: F821
        for off, iv, d, pop in pattern:
            if off >= ln: continue
            m = root + iv
            S.put("bass", inst(int(m), round(d * S.beat, 3), 0.85, pop) if inst is ebass else inst(int(m), round(d * S.beat, 3), 0.85), S.T(b, bt + off), g, 0, 0.04)
        if approach and ln >= 4:
            nxt = ch[(idx + 1) % len(ch)][2]
            nroot = near(chord(nxt)[0], root, lo, hi)  # noqa: F821
            if nroot != root:
                m = nroot - 1 if nroot > root else nroot + 1
                S.put("bass", inst(int(m), round(0.22 * S.beat, 3), 0.7, False) if inst is ebass else inst(int(m), round(0.22 * S.beat, 3), 0.7), S.T(b, bt + ln - 0.25), g * 0.8, 0, 0.04)


def stabs(S, ch, bars, inst, hits, lo=55, top=72, g=0.5, pan=0.25, rv=0.18, vel=0.8, every=1):
    """chord stabs at fixed spots in each chord: hits = [(beat, length)]"""
    for b, bt, c, ln in ch:
        if b >= bars or b % every: continue
        v = voicing(c, lo, top)  # noqa: F821
        for off, d in hits:
            if off >= ln: continue
            for i, m in enumerate(v): S.put("music", inst(int(m), round(d * S.beat, 3), vel), S.T(b, bt + off) + i * 0.003, g / len(v) ** 0.5, pan - i * 0.08, rv)


def strum(S, c, t, inst, g=0.45, pan=-0.2, down=True, d=1.0, vel=0.7, lo=48, rv=0.15):
    r0 = near(chord(c)[0], lo - 4, lo - 10, lo + 2)  # noqa: F821
    notes = [r0, r0 + 7] + voicing(c, lo + 4, lo + 19)  # noqa: F821
    notes = notes if down else notes[::-1]
    for i, m in enumerate(notes): S.put("music", inst(int(m), round(d, 3), vel), t + i * 0.011, g / len(notes) ** 0.5, pan + i * 0.04, rv)


def head_solo_out(S, ch, form, lead, lead_kw, solo_inst, solo_kw, seed, out_inst=None, out_kw=None, lo=62, hi=81, dens=0.55, s_lo=60, s_hi=84, lead_g=0.55, solo_g=0.5, longs=False):
    head_and_solo(S, ch, form, lead, lead_kw, solo_inst, solo_kw, seed, lead_g, solo_g, lo, hi, dens, out_inst, out_kw, longs, s_lo, s_hi)  # noqa: F821


# ---------------------------------------------------------------- the tracks
def t_lobby():
    form = ["Ebmaj7", "Cm9", "Fm9", "Bb13", "Gm7", "Cm9", "Abmaj7", "Bb7sus"]
    bars = 4 * len(form)
    S = Song("lobby_calm", 74, bars, 4, 0.0, 2.0, 2.8)  # noqa: F821
    ch = chart(tile(form, bars), 4)  # noqa: F821
    stabs(S, ch, bars, epiano, [(0, 2.8), (2.5, 1.4)], 51, 68, 0.5, -0.2, 0.3, 0.6)  # noqa: F821
    bass_pattern(S, ch, bars, [(0, 0, 1.6, False), (1.75, 7, 0.5, False), (2.5, 12, 1.2, False)], ebass, 31, 48, 0.75)
    for b in range(bars):
        S.put("drums", kick(0.5), S.T(b, 0), 0.5, 0, 0); S.put("drums", kick(0.4), S.T(b, 2.5), 0.35, 0, 0)  # noqa: F821
        for k in (1, 3): S.put("drums", rim(), S.T(b, k), 0.35, -0.1, 0.2)  # noqa: F821
        for k in range(8): S.put("drums", hat(False, k), S.T(b, k / 2), 0.13 if k % 2 else 0.18, 0.3, 0.03)
    for i, rep in enumerate((0, 8, 16, 24)):
        line = melody(S, chart(form, 4), 0, 8, 7100 + i * 5, 0.45, 67, 86, longs=True)  # noqa: F821
        play_line(S, [(b + rep, bt, m, d) for b, bt, m, d in line], vibes if i % 2 == 0 else epiano, 0.48, 0.18, 0.34, 0.62)  # noqa: F821
    S.render(-20.0)


def t_soul():
    A = ["Dm9", "Dm9", "G13", "G13", "Dm9", "Dm9", "Bbmaj7", "A7#11"]
    B = ["Gm9", "C13", "Fmaj7", "Bbmaj7", "Em7b5", "A7b9", "Dm9", "A7sus"]
    form = A + B; bars = 3 * len(form)
    S = Song("soul_action", 96, bars, 4, 0.0, 1.3, 2.2)  # noqa: F821
    ch = chart(tile(form, bars), 4)  # noqa: F821
    kit16(S, bars, kicks=(0, 0.75, 2.5), claps=True)
    bass_pattern(S, ch, bars, [(0, 0, 0.7, False), (0.75, 0, 0.25, False), (1.5, 12, 0.3, True), (2.5, 7, 0.5, False), (3.25, 10, 0.3, False)], ebass, 31, 50, 0.85)
    stabs(S, ch, bars, epiano, [(0, 0.4), (1.5, 0.35), (2.75, 0.8)], 52, 69, 0.55, -0.25, 0.22, 0.65)  # noqa: F821
    for b, bt, c, ln in ch:
        if b < bars: [S.put("music", organ(int(m), round(ln * S.beat * 0.95, 3), 0.5), S.T(b, bt), 0.25, 0.3, 0.2) for m in voicing(c, 55, 72)]  # noqa: F821
    head = melody(S, chart(form, 4), 0, len(form), 8101, 0.5, 65, 84)  # noqa: F821
    play_line(S, head, trumpet, 0.42, 0.15, 0.24, 0.85)  # noqa: F821
    play_line(S, [(b, bt, m - 12, d) for b, bt, m, d in head], horn, 0.36, -0.15, 0.24, 0.8, {"kind": "sax"})  # noqa: F821
    play_line(S, solo(S, chart(form, 4), len(form), len(form), 8102, 58, 80), horn, 0.5, -0.05, 0.28, 0.8, {"kind": "sax"})  # noqa: F821
    out = [(b + 2 * len(form), bt, m, d) for b, bt, m, d in head if b < len(form) - 4] + [(b + 2 * len(form), bt, m, d) for b, bt, m, d in melody(S, chart(form, 4), len(form) - 4, 4, 8103, 0.5, 65, 84)]  # noqa: F821
    play_line(S, out, trumpet, 0.42, 0.15, 0.24, 0.85)  # noqa: F821
    play_line(S, [(b, bt, m - 12, d) for b, bt, m, d in out], horn, 0.36, -0.15, 0.24, 0.8, {"kind": "sax"})  # noqa: F821
    S.render(-18.5)


def t_porch():
    form = ["E7", "A7", "E7", "E7", "A7", "A7", "E7", "C#m7", "F#m7", "B7", "E7 C#7", "F#m7 B7"]
    bars = 3 * len(form)
    S = Song("porch_action", 88, bars, 4, 0.66, 1.4, 2.4)  # noqa: F821
    ch = chart(tile(form, bars), 4)  # noqa: F821
    for b, bt, c, ln in ch:
        if b >= bars: break
        for k in range(int(ln)):
            strum(S, c, S.T(b, bt + k), steel, 0.42, -0.25, True, 0.5 * S.beat, 0.7 if k % 2 == 0 else 0.5)
            strum(S, c, S.T(b, bt + k + 0.5), steel, 0.3, -0.25, False, 0.3 * S.beat, 0.45)
    walk(S, ch, bars, bass, 28, 48, 0.9, two=True)  # noqa: F821
    kit_swing(S, bars, 0.12, True)  # noqa: F821
    blues = [4, 7, 9, 10, 11, 2]  # E blues

    def riff(bar0, seed):
        rr = np.random.default_rng(seed); out = []; prev = 71  # noqa: F821
        for b in range(bar0, bar0 + 2):
            k = 0.0 if b == bar0 else 0.5
            while k < (4 if b == bar0 else 2.5):
                pc = int(rr.choice(blues)); m = near(pc, prev + int(rr.choice([-3, -2, 2, 3])), 62, 79)  # noqa: F821
                d = float(rr.choice([0.5, 1.0, 1.5]))
                out.append((b, k, m, d * 0.9)); prev = m; k += d
        return out
    head = []
    for p in range(0, 12, 4): head += riff(p, 6600 + p)
    play_line(S, head, harmonica, 0.55, 0.15, 0.25, 0.85)  # noqa: F821
    play_line(S, solo(S, chart(form, 4), 12, 12, 6611, 60, 79), steel, 0.6, 0.2, 0.2, 0.8)  # noqa: F821
    head3 = [(b + 24, bt, m, d) for b, bt, m, d in head[: len(head) * 2 // 3]] + [(b + 24, bt, m, d) for b, bt, m, d in riff(8, 6699)]
    play_line(S, head3, harmonica, 0.55, 0.15, 0.25, 0.85)  # noqa: F821
    S.render(-19.0)


def t_groove():
    form = ["E9", "E9", "E9", "E9", "A13", "A13", "E9", "E9", "B7#11", "A13", "E9", "B7#11"]
    bars = 3 * len(form)
    S = Song("groove_action", 108, bars, 4, 0.0, 1.1, 2.0)  # noqa: F821
    ch = chart(tile(form, bars), 4)  # noqa: F821
    kit16(S, bars, kicks=(0, 1.75, 2.5, 3.25), opens=(1.5, 3.5))
    bass_pattern(S, ch, bars, [(0, 0, 0.4, False), (0.75, 12, 0.2, True), (1.0, 10, 0.25, False), (1.5, 12, 0.2, True), (2.0, 7, 0.4, False), (2.75, 0, 0.2, False), (3.0, 3, 0.25, False), (3.5, 4, 0.4, False)], ebass, 28, 47, 0.9, approach=False)
    # clavinet: a 16th-note riff on the chord, accents moving through the bar
    for b, bt, c, ln in ch:
        if b >= bars: break
        v = voicing(c, 55, 70)  # noqa: F821
        for k, hitp in enumerate((0, 0.5, 0.75, 1.25, 2.0, 2.5, 2.75, 3.25, 3.5)):
            if hitp >= ln: continue
            for i, m in enumerate(v[:3]): S.put("music", clav(int(m), round(0.18 * S.beat, 3), 0.9 if k % 3 == 0 else 0.6), S.T(b, bt + hitp) + i * 0.002, 0.32, -0.3, 0.1)
        for k in range(16):
            if k % 4 in (1, 3): S.put("music", egtr(int(v[1] + 12), 0.1, 0.7, True), S.T(b, bt + k / 4), 0.5, 0.35, 0.08)
    stabs(S, ch, bars, trumpet, [(3.5, 0.3)], 62, 77, 0.45, 0.1, 0.2, 0.9, every=2)
    head = melody(S, chart(form, 4), 0, len(form), 9201, 0.55, 64, 83)  # noqa: F821
    play_line(S, head, horn, 0.5, 0.1, 0.22, 0.85, {"kind": "sax"})  # noqa: F821
    play_line(S, solo(S, chart(form, 4), len(form), len(form), 9202, 60, 84), organ, 0.95, -0.1, 0.2, 0.85)  # noqa: F821
    out = [(b + 2 * len(form), bt, m, d) for b, bt, m, d in head if b < len(form) - 4] + [(b + 2 * len(form), bt, m, d) for b, bt, m, d in melody(S, chart(form, 4), len(form) - 4, 4, 9203, 0.55, 64, 83)]  # noqa: F821
    play_line(S, out, trumpet, 0.45, 0.1, 0.22, 0.85)  # noqa: F821
    S.render(-18.5)


def t_motown():
    form = ["C", "Am", "F", "G", "C", "Am", "Dm7", "G7", "F", "G", "Em7", "Am", "Dm7", "G7", "C", "G7"]
    bars = 3 * len(form)
    S = Song("motown_action", 122, bars, 4, 0.0, 1.3, 2.2)  # noqa: F821
    ch = chart(tile(form, bars), 4)  # noqa: F821
    for b in range(bars):
        for k in range(4):
            S.put("drums", snare(0.8), S.T(b, k), 0.42 if k % 2 == 0 else 0.6, -0.05, 0.15)
            S.put("drums", kick(0.8), S.T(b, k), 0.5 if k % 2 == 0 else 0.3, 0, 0)  # noqa: F821
            S.put("drums", tamb(k), S.T(b, k), 0.55 if k % 2 else 0.25, -0.35, 0.08)
            S.put("drums", tamb(k + 3), S.T(b, k + 0.5), 0.2, -0.35, 0.08)
            S.put("drums", hat(False, k), S.T(b, k + 0.5), 0.16, 0.3, 0.02)
    # a busy melodic bass in 8ths and a piano pumping quarters
    bass_pattern(S, ch, bars, [(0, 0, 0.45, False), (1.0, 7, 0.45, False), (1.5, 12, 0.3, False), (2.0, 7, 0.45, False), (2.5, 4, 0.3, False), (3.0, 0, 0.45, False), (3.5, 2, 0.3, False)], ebass, 31, 52, 0.85, approach=False)
    stabs(S, ch, bars, piano, [(0, 0.45), (1, 0.45), (2, 0.45), (3, 0.45)], 55, 72, 0.5, 0.2, 0.15, 0.62)  # noqa: F821
    for b, bt, c, ln in ch:
        if b < bars:
            for k, m in enumerate(voicing(c, 60, 76)): S.put("music", pad(int(m), round(ln * S.beat, 3), 0.8), S.T(b, bt), 0.4, -0.3 + k * 0.15, 0.3)  # noqa: F821
    head = melody(S, chart(form, 4), 0, len(form), 9301, 0.55, 67, 86)  # noqa: F821
    play_line(S, head, vibes, 0.55, 0.15, 0.25, 0.85)  # noqa: F821
    play_line(S, [(b, bt, m - 12, d) for b, bt, m, d in head], horn, 0.3, -0.1, 0.25, 0.75, {"kind": "sax"})  # noqa: F821
    play_line(S, solo(S, chart(form, 4), len(form), len(form), 9302, 62, 84), trumpet, 0.42, -0.1, 0.25, 0.85)  # noqa: F821
    out = [(b + 2 * len(form), bt, m, d) for b, bt, m, d in head if b < len(form) - 4] + [(b + 2 * len(form), bt, m, d) for b, bt, m, d in melody(S, chart(form, 4), len(form) - 4, 4, 9303, 0.55, 67, 86)]  # noqa: F821
    play_line(S, out, vibes, 0.55, 0.15, 0.25, 0.85)  # noqa: F821
    play_line(S, [(b, bt, m - 12, d) for b, bt, m, d in out], horn, 0.3, -0.1, 0.25, 0.75, {"kind": "sax"})  # noqa: F821
    S.render(-18.5)


def t_highlife():
    form = ["G", "C", "D7", "G", "G", "C", "D7", "G", "C", "G", "Am7", "D7"]
    bars = 3 * len(form)
    S = Song("highlife_action", 116, bars, 4, 0.0, 1.2, 2.0)  # noqa: F821
    ch = chart(tile(form, bars), 4)  # noqa: F821
    for b in range(bars):
        for k, (bt, hi) in enumerate(((0, True), (0.5, True), (1.5, False), (2, True), (2.5, True), (3.5, False))):
            S.put("drums", bell(hi), S.T(b, bt), 0.5, 0.45, 0.1)
        for bt, hi in ((0.5, True), (1.0, False), (1.75, True), (2.5, True), (3.0, False), (3.5, True)): S.put("drums", conga(hi), S.T(b, bt), 0.4, -0.3, 0.08)  # noqa: F821
        for k in range(8): S.put("drums", shaker(), S.T(b, k / 2), 0.28 if k % 2 else 0.2, 0.2, 0.03)  # noqa: F821
        S.put("drums", kick(0.7), S.T(b, 0), 0.6, 0, 0); S.put("drums", kick(0.6), S.T(b, 2), 0.5, 0, 0)  # noqa: F821
        S.put("drums", rim(), S.T(b, 1), 0.3, -0.1, 0.1); S.put("drums", rim(), S.T(b, 3), 0.3, -0.1, 0.1)  # noqa: F821
    bass_pattern(S, ch, bars, [(0, 0, 0.8, False), (1.5, 7, 0.4, False), (2.0, 12, 0.8, False), (3.5, 7, 0.4, False)], ebass, 31, 50, 0.85, approach=False)
    # two guitars that interlock: one high arpeggio on the 16ths, one lower on the off-beats
    for b, bt, c, ln in ch:
        if b >= bars: break
        tn = sorted(near(pc, 67, 60, 79) for pc in tones(c))  # noqa: F821
        seq = [tn[0], tn[1], tn[2], tn[1] + 12 if tn[1] + 12 < 84 else tn[1]]
        for k in range(int(ln * 4)):
            if k % 4 == 2: continue
            S.put("music", egtr(int(seq[k % 4] + (12 if k % 8 >= 4 else 0)), 0.18, 0.62), S.T(b, bt + k / 4), 0.3, 0.35, 0.18)
        for k in range(int(ln)):
            v = voicing(c, 52, 66)  # noqa: F821
            S.put("music", egtr(int(v[k % len(v)]), 0.3, 0.6), S.T(b, bt + k + 0.5), 0.36, -0.35, 0.18)
    head = melody(S, chart(form, 4), 0, len(form), 9401, 0.6, 64, 83)  # noqa: F821
    play_line(S, head, horn, 0.48, 0.05, 0.24, 0.85, {"kind": "sax"})  # noqa: F821
    play_line(S, [(b, bt, m + 4 if m + 4 < 88 else m, d) for b, bt, m, d in head], trumpet, 0.3, -0.05, 0.24, 0.8)  # noqa: F821
    play_line(S, solo(S, chart(form, 4), len(form), len(form), 9402, 62, 86), egtr, 0.75, 0.1, 0.2, 0.85)  # noqa: F821
    out = [(b + 2 * len(form), bt, m, d) for b, bt, m, d in head if b < len(form) - 4] + [(b + 2 * len(form), bt, m, d) for b, bt, m, d in melody(S, chart(form, 4), len(form) - 4, 4, 9403, 0.6, 64, 83)]  # noqa: F821
    play_line(S, out, horn, 0.48, 0.05, 0.24, 0.85, {"kind": "sax"})  # noqa: F821
    S.render(-18.5)


def t_organ():
    form = ["Bb", "Bb7", "Eb", "Ebm6", "Bb", "Gm7", "Cm7", "F7", "Bb", "Bb7", "Eb", "E7", "Bb", "G7", "Cm7 F7", "Bb F7"]
    bars = 2 * len(form)
    S = Song("organ_action", 64, bars, 4, 0.667, 2.0, 3.0)  # noqa: F821
    ch = chart(tile(form, bars), 4)  # noqa: F821
    for b in range(bars):
        for k in range(4):
            for j in range(3): S.put("drums", hat(False, j), S.T(b, k + j / 3), 0.16 if j == 0 else 0.1, 0.3, 0.03)
        S.put("drums", kick(0.7), S.T(b, 0), 0.6, 0, 0); S.put("drums", kick(0.5), S.T(b, 2 + 2 / 3), 0.4, 0, 0)  # noqa: F821
        for k in (1, 3): S.put("drums", snare(1.2), S.T(b, k), 0.42, -0.05, 0.3)
    # piano triplets on every beat, organ holding the chord, a slow bass
    for b, bt, c, ln in ch:
        if b >= bars: break
        v = voicing(c, 55, 71)  # noqa: F821
        for k in range(int(ln)):
            for j in range(3):
                for i, m in enumerate(v): S.put("music", piano(int(m), round(0.3 * S.beat, 3), 0.5 if j else 0.62), S.T(b, bt + k + j / 3) + i * 0.004, 0.26, 0.25, 0.25)  # noqa: F821
        for m in voicing(c, 50, 66): S.put("music", organ(int(m), round(ln * S.beat * 0.97, 3), 0.55), S.T(b, bt), 0.3, -0.25, 0.25)  # noqa: F821
        root = near(chord(c)[0], 36, 29, 45)  # noqa: F821
        S.put("bass", ebass(int(root), round(1.4 * S.beat, 3), 0.8, False), S.T(b, bt), 0.8, 0, 0.06)
        if ln >= 4: S.put("bass", ebass(int(root + 7), round(0.6 * S.beat, 3), 0.7, False), S.T(b, bt + 2 + 2 / 3), 0.65, 0, 0.06)
    head = melody(S, chart(form, 4), 0, len(form), 9501, 0.45, 60, 79, longs=True)  # noqa: F821
    play_line(S, head, horn, 0.55, 0.1, 0.3, 0.85, {"kind": "sax"})  # noqa: F821
    out = [(b + len(form), bt, m, d) for b, bt, m, d in head if b < len(form) // 2] + [(b + len(form), bt, m, d) for b, bt, m, d in solo(S, chart(form, 4), len(form) // 2, len(form) // 2, 9502, 62, 84)]  # noqa: F821
    play_line(S, out, organ, 0.9, -0.1, 0.25, 0.85)  # noqa: F821
    S.render(-19.0)


def t_acid():
    form = ["Am9", "Am9", "D9", "D9", "Am9", "Am9", "Fmaj7", "E7#11", "Dm9", "G13", "Cmaj7", "Fmaj7", "Bm7b5", "E7b9", "Am9", "E7sus"]
    bars = 3 * len(form)
    S = Song("acid_action", 100, bars, 4, 0.56, 1.3, 2.2)  # noqa: F821
    ch = chart(tile(form, bars), 4)  # noqa: F821
    for b in range(bars):
        for k in range(8): S.put("drums", hat(False, k), S.T(b, k / 2), 0.26 if k % 2 == 0 else 0.17, 0.3, 0.02)
        if b % 2 == 1: S.put("drums", hat(True, b), S.T(b, 3.5), 0.22, 0.3, 0.04)
        for k in (0, 1.75, 2.5) if b % 2 == 0 else (0, 0.5, 2.5): S.put("drums", kick(0.9), S.T(b, k), 0.8, 0, 0)  # noqa: F821
        for k in (1, 3): S.put("drums", snare(0.9), S.T(b, k), 0.6, -0.05, 0.12)
        if S.r.random() < 0.5: S.put("drums", ghost(), S.T(b, 3.75), 1.0, -0.1, 0.05)
        for bt in (0.5, 2.0, 3.0): S.put("drums", conga(bt != 2.0), S.T(b, bt), 0.22, -0.35, 0.08)  # noqa: F821
    walk(S, ch, bars, bass, 28, 50, 0.95)  # noqa: F821
    comp(S, ch, bars, epiano, 0.55, "charleston", 52, 69, -0.25, 0.22)  # noqa: F821
    head_solo_out(S, chart(form, 4), len(form), horn, {"kind": "flute"}, vibes, {}, 9601, out_inst=horn, out_kw={"kind": "flute"}, lo=67, hi=86, dens=0.55, s_lo=64, s_hi=88)
    S.render(-18.5)


TRACKS = {"lobby": t_lobby, "soul": t_soul, "porch": t_porch, "groove": t_groove, "motown": t_motown, "highlife": t_highlife, "organ": t_organ, "acid": t_acid}  # noqa: F811


# ---------------------------------------------------------------- effects
def sfx():  # noqa: F811
    out = {}

    def swish(d=0.08, lo=1500, hi=7000, g=0.5, seed=0, curve=2.0):
        n = ns(d); t = tt(n)  # noqa: F821
        e = (t / d) ** 0.4 * (1 - t / d) ** curve
        return bp(nz(n, rng(f"spw{seed}")), lo, hi) * e * g  # noqa: F821

    def tick(f=2600, d=0.03, g=0.5, seed=0):
        n = ns(d); t = tt(n)  # noqa: F821
        return (bp(nz(n, rng(f"spt{seed}")), f * 0.6, f * 1.6) * np.exp(-t / 0.004) + np.sin(2 * np.pi * f * 0.45 * t) * np.exp(-t / 0.006) * 0.3) * g  # noqa: F821

    def felt(d=0.12, g=0.6, f=160, seed=0):
        """a card landing on felt: a soft, low pat"""
        n = ns(d); t = tt(n)  # noqa: F821
        return (lp(nz(n, rng(f"spf{seed}")), 900) * np.exp(-t / 0.014) * 0.9 + np.sin(2 * np.pi * f * t) * np.exp(-t / 0.022) * 0.45) * g  # noqa: F821

    def chip(f=3100, seed=0, g=0.5):
        """a clay chip: two short resonant clacks"""
        n = ns(0.12); t = tt(n)  # noqa: F821
        y = (np.sin(2 * np.pi * f * t) + 0.6 * np.sin(2 * np.pi * f * 1.47 * t)) * np.exp(-t / 0.012) + bp(nz(n, rng(f"chp{seed}")), 2000, 7000) * np.exp(-t / 0.004) * 0.6  # noqa: F821
        return y * g

    def mix(total, parts):
        y = np.zeros(ns(total))  # noqa: F821
        for x, at, g in parts:
            i = ns(at); k = min(len(x), len(y) - i)  # noqa: F821
            if k > 0: y[i:i + k] += x[:k] * g
        return y

    def run(notes, inst, gap, d, g, vel=0.8, at=0.0):
        return [(inst(m, d, vel), at + i * gap, g) for i, m in enumerate(notes)]

    # shuffle: a riffle (speeding up), the bridge, then the deck squared on the table
    parts, tp = [], 0.0
    for i in range(48):
        tp += 0.026 - 0.011 * (i / 48)
        parts.append((tick(2300 + (i % 5) * 320, 0.02, 0.3, 40 + i), tp, 1.0))
    parts.append((swish(0.36, 800, 5200, 0.6, 1, 1.2), tp + 0.05, 1.0))
    parts.append((felt(0.12, 0.6, 190, 2), tp + 0.44, 1.0))
    parts.append((tick(1700, 0.03, 0.4, 3), tp + 0.45, 1.0))
    out["shuffle"] = mix(tp + 0.75, parts)
    out["deal"] = mix(0.15, [(swish(0.06, 1900, 8200, 0.55, 4), 0, 1), (tick(3000, 0.02, 0.3, 5), 0.05, 1)])
    out["pick"] = mix(0.16, [(swish(0.08, 1400, 7000, 0.45, 6, 1.1), 0, 1), (tick(3300, 0.02, 0.22, 7), 0.07, 1)])
    out["play"] = mix(0.24, [(swish(0.05, 1500, 7000, 0.45, 8), 0, 1), (felt(0.13, 0.75, 170, 9), 0.04, 1), (tick(2400, 0.03, 0.35, 10), 0.042, 1)])
    # trump: a harder slap and a short muted-brass "bwap"
    out["trump"] = mix(0.7, [(swish(0.05, 1200, 7000, 0.55, 11), 0, 1), (felt(0.16, 1.0, 140, 12), 0.035, 1), (tick(2000, 0.03, 0.5, 13), 0.036, 1)]
                       + [(horn(m, 0.16, 0.9, "harmon"), 0.06, 0.35) for m in (55, 62)])  # noqa: F821
    # spades broken: a rising soul brass lick and a bell
    out["broken"] = mix(1.6, run([62, 65, 67, 70], trumpet, 0.06, 0.12, 0.4, 0.9) + [(trumpet(74, 0.5, 0.9), 0.26, 0.42), (horn(62, 0.5, 0.8, "sax"), 0.26, 0.3), (vibes(86, 0.4, 0.7), 0.27, 0.35)])  # noqa: F821
    # a trick swept in: four cards sliding into one pile
    out["collect"] = mix(0.45, [(swish(0.09, 900 + i * 200, 5500, 0.38, 20 + i, 1.4), i * 0.035, 1) for i in range(4)] + [(felt(0.1, 0.35, 200, 24), 0.2, 1)])
    out["bid"] = mix(0.3, [(chip(3000, 1), 0, 1), (chip(2600, 2, 0.4), 0.07, 1)])
    out["nil"] = mix(1.3, run([72, 79], vibes, 0.09, 0.35, 0.5, 0.85) + [(chip(3400, 3, 0.35), 0, 1)])  # noqa: F821
    # a Nil made: a bright Rhodes and vibes major-9 spread with a clap
    out["nilmade"] = mix(2.4, run([60, 64, 67, 71, 74, 79], epiano, 0.05, 0.9, 0.42, 0.85) + run([84, 88, 91], vibes, 0.07, 0.5, 0.4, 0.8, 0.3) + [(clap(), 0.3, 0.6)])  # noqa: F821
    out["nilfail"] = mix(1.5, [(horn(m, d, 0.85, "harmon"), at, 0.45) for m, at, d in ((60, 0, 0.22), (59, 0.24, 0.22), (58, 0.48, 0.22), (57, 0.72, 0.6))])  # noqa: F821
    out["made"] = mix(1.6, [(trumpet(m, 0.14, 0.9), 0, 0.3) for m in (67, 72, 76)] + [(trumpet(m, 0.7, 0.9), 0.18, 0.3) for m in (69, 74, 77)] + [(clap(), 0.18, 0.5), (kick(0.8), 0.18, 0.4)])  # noqa: F821
    out["set"] = mix(1.9, [(trumpet(m, 0.22, 0.8), i * 0.22, 0.38) for i, m in enumerate((67, 63, 60))] + [(trumpet(m, 0.9, 0.75), 0.66, 0.3) for m in (54, 59, 62)] + [(ebass(31, 0.9, 0.9, False), 0.66, 0.7), (felt(0.25, 0.8, 70, 30), 0.66, 1)])
    # the bag penalty: a comic clavinet tumble and a low bonk
    out["bagpen"] = mix(1.4, run([72, 70, 67, 64, 60], clav, 0.07, 0.12, 0.6, 0.9) + [(ebass(28, 0.5, 0.95, True), 0.38, 0.8), (felt(0.2, 0.7, 60, 31), 0.38, 1)])
    out["win"] = mix(1.8, [(epiano(m, 1.0, 0.85), 0.0, 0.32) for m in (55, 60, 64, 67, 71)] + run([79, 83, 86], vibes, 0.07, 0.4, 0.4, 0.8, 0.05) + [(clap(), 0.0, 0.45)])  # noqa: F821
    out["lose"] = mix(1.6, run([67, 63, 60], epiano, 0.2, 0.6, 0.45, 0.7) + [(epiano(m, 1.0, 0.6), 0.42, 0.28) for m in (44, 56, 60, 63)])  # noqa: F821
    # the match: a full soul fanfare — horn hits, drum fill, a big chord with clap and cymbal
    fan = [(trumpet(m, 0.13, 0.95), 0.0 + k * 0.16, 0.3) for k in range(3) for m in (67, 71, 74)]
    fan += [(trumpet(m, 1.6, 0.95), 0.5, 0.3) for m in (72, 76, 79, 84)] + [(horn(m, 1.6, 0.9, "sax"), 0.5, 0.3) for m in (60, 64, 67)]  # noqa: F821
    fan += [(snare(0.7), 0.0 + i * 0.08, 0.25 + i * 0.04) for i in range(6)] + [(kick(1.0), 0.5, 0.7), (clap(), 0.5, 0.6), (ride(True), 0.5, 0.7), (hat(True, 1), 0.5, 0.5)]  # noqa: F821
    fan += [(epiano(m, 2.2, 0.9), 0.5, 0.3) for m in (48, 55, 60, 64, 67)] + [(ebass(36, 1.6, 0.95, False), 0.5, 0.7)] + run([84, 88, 91, 96], vibes, 0.08, 0.5, 0.35, 0.8, 0.9)  # noqa: F821
    out["match"] = mix(3.8, fan)
    out["matchlose"] = mix(2.8, run([70, 67, 65, 62], epiano, 0.26, 0.9, 0.42, 0.65) + [(epiano(m, 1.6, 0.55), 1.0, 0.28) for m in (39, 51, 55, 58, 62)] + [(ebass(27, 1.4, 0.8, False), 1.0, 0.6)])  # noqa: F821
    out["click"] = mix(0.1, [(tick(2100, 0.03, 0.4, 50), 0, 1), (chip(3600, 51, 0.15), 0, 1)])
    out["coin"] = mix(1.6, run([88, 95], vibes, 0.08, 0.25, 0.55, 0.9) + [(bell(True), 0, 0.5)])  # noqa: F821
    out["deny"] = mix(0.35, [(felt(0.2, 0.7, 100, 52), 0, 1), (ebass(33, 0.12, 0.7, False), 0, 0.5)])
    out["hint"] = mix(1.6, run([79, 83, 86], vibes, 0.08, 0.3, 0.45, 0.8))  # noqa: F821
    out["select"] = mix(0.08, [(tick(3500, 0.03, 0.32, 53), 0, 1)])
    out["turn"] = mix(1.2, run([76, 81], vibes, 0.08, 0.35, 0.32, 0.7))  # noqa: F821
    out["swap"] = mix(0.5, [(swish(0.09, 1200, 6500, 0.5, 60, 1.2), 0, 1), (swish(0.09, 1400, 7000, 0.45, 61, 1.2), 0.14, 1), (tick(2800, 0.02, 0.3, 62), 0.24, 1)])
    for k, y in out.items():
        y = fade(np.asarray(y, dtype=np.float64), 0.0005, 0.03)  # noqa: F821
        write_wav(f"sfx_spades_{k}", np.stack([y, y]), peak=0.85 if k not in ("select", "click", "deal", "pick", "play", "turn", "bid", "collect") else 0.62)  # noqa: F821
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
        v["name"] = "music_spades_" + k
    with open(os.path.join(OUT, "manifest_spades.json"), "w") as fh: json.dump(META, fh, indent=1)  # noqa: F821
    for k, v in META["music"].items(): print(f'  "a:spades_{k}": {{ loop: {v["loop"]} }},')
    print("done in %.1fs" % (time.time() - t0))
