"""Neon Ace Hold'em key art, made from the real game: opens a tournament mid-hand through the dev hook
(window.__holdem.load) — you hold the nut flush on the turn and face a bet — and captures the table (headless Chrome,
muted) into scripts/art/out/holdem, then lays the captures out with a neon title on a drawn casino-floor background
into the card (600x800), cover (1280x720), poster (1000x1500) and og.jpg (1200x630). Also draws the felt texture the
table uses (felt.webp). No characters: cards, chips, felt and neon only.

usage: PORT=3007 python scripts/art/holdem_art.py [felt] [capture] [build]
"""
import json
import os
import random
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "neon-ace-holdem")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "holdem")
BOLD = next((f for f in ("C:/Windows/Fonts/ariblk.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/Library/Fonts/Arial Black.ttf") if os.path.exists(f)), None)
SANS = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PINK, CYAN, GOLD = (255, 79, 216), (79, 227, 255), (255, 210, 77)

HIDE = """nextjs-portal, [data-nextjs-toast], [data-next-badge-root] { display: none !important; }
div.pointer-events-none.absolute.inset-x-0.top-0.z-30 { display: none !important; }
button[aria-label="Pause"] { display: none !important; }"""


def card(s, r): return s * 13 + r - 2  # suits: 0 spades, 1 hearts, 2 diamonds, 3 clubs; ranks 2..14


def saved():
    """six players, button on seat 3; preflop you raised to 300 and two called; the flop K♠ 9♠ 4♦ was bet and called
    heads-up; the turn 2♠ gives you the nut flush, and Vince bets 800 into you"""
    holes = [[card(0, 14), card(0, 12)], [card(1, 7), card(3, 3)], [card(2, 11), card(3, 6)], [card(1, 13), card(2, 10)], [card(3, 13), card(1, 9)], [card(2, 5), card(1, 3)]]
    board = [card(0, 13), card(0, 9), card(2, 4), card(0, 2)]
    used = {c for h in holes for c in h} | set(board)
    rest = [c for c in range(52) if c not in used]
    random.Random(5).shuffle(rest)
    burned, deck = rest[:2], rest[2:]
    blinds = {"sb": 50, "bb": 100, "ante": 0}
    start = [2900, 1240, 1800, 1650, 3100, 1310]
    total = [800, 0, 0, 300, 1600, 100]
    bet = [0, 0, 0, 0, 800, 0]
    folded = [False, True, True, True, False, True]
    seats = [{"inHand": True, "stack": start[i] - total[i], "cards": holes[i], "folded": folded[i], "allIn": False, "bet": bet[i], "total": total[i], "acted": 1 if i == 4 else -1} for i in range(6)]
    L = lambda s, k, a, to, st: {"seat": s, "kind": k, "amount": a, "to": to, "allIn": False, "street": st}  # noqa: E731
    log = [L(4, "sb", 50, 50, "preflop"), L(5, "bb", 100, 100, "preflop"), L(0, "raise", 300, 300, "preflop"), L(1, "fold", 0, 0, "preflop"), L(2, "fold", 0, 0, "preflop"),
           L(3, "call", 300, 300, "preflop"), L(4, "call", 250, 300, "preflop"), L(5, "fold", 0, 100, "preflop"),
           L(4, "check", 0, 0, "flop"), L(0, "bet", 500, 500, "flop"), L(3, "fold", 0, 0, "flop"), L(4, "call", 500, 500, "flop"), L(4, "bet", 800, 800, "turn")]
    hand = {"limit": "nl", "blinds": blinds, "button": 3, "sb": 4, "bb": 5, "deck": deck, "board": board, "burned": burned, "seats": seats, "street": "turn", "turn": 0,
            "current": 800, "minRaise": 800, "raises": 1, "capCount": 1, "lastAggressor": 4, "exposed": False, "log": log, "over": False, "result": None}
    P = lambda i, n, nm, ini, col, lv: {"id": i, "name": nm, "initials": ini, "color": col, "level": lv, "stack": start[n], "busted": False, "place": 0, "buyins": 1}  # noqa: E731
    players = [P("you", 0, "You", "You", "#ffd24d", "you"), P("ruby", 1, "Ruby Lane", "RL", "#e17055", "hard"), P("dex", 2, "Dex Holloway", "DH", "#2e86de", "hard"),
               P("lola", 3, "Lola Santos", "LS", "#e84393", "medium"), P("vince", 4, "Vince Calloway", "VC", "#c0392b", "hard"), P("suki", 5, "Suki Tanaka", "ST", "#16a085", "hard")]
    ladder = [[10, 20, 0], [15, 30, 0], [25, 50, 0], [50, 100, 0], [75, 150, 0], [100, 200, 0], [150, 300, 25], [200, 400, 50], [300, 600, 75], [400, 800, 100]]
    game = {"kind": "sng", "limit": "nl", "speed": "standard", "players": players, "button": 3, "handNo": 33, "level": 3,
            "structure": {"levels": [{"sb": a, "bb": b, "ante": c} for a, b, c in ladder], "hands": 10}, "start": 1500, "out": [], "seen": [33] * 6, "played": [9, 12, 8, 10, 11, 7], "over": False, "winner": -1}
    track = {"kos": 0, "bestPot": 0, "flush": False, "straight": False, "boat": False, "bluff": False, "shortest": False, "worstLoss": 0, "hands": 33}
    return {"kind": "tour", "event": 305, "day": "", "room": 3, "game": game, "hand": hand, "before": start, "track": track, "started": 0}


def felt():
    """a seamless felt-fibre texture (grey, used in soft-light over the casino colour)"""
    os.makedirs(OUT, exist_ok=True)
    n = 256
    r = np.random.default_rng(777)
    base = r.normal(0, 1, (n, n))
    f = np.fft.fft2(base)
    ky, kx = np.meshgrid(np.fft.fftfreq(n), np.fft.fftfreq(n), indexing="ij")
    k = np.sqrt(kx ** 2 + ky ** 2) + 1e-6
    fine = np.real(np.fft.ifft2(f * (k > 0.2) * (k < 0.5)))
    mid = np.real(np.fft.ifft2(f * np.exp(-((k - 0.05) / 0.03) ** 2)))
    img = 128 + (0.75 * fine / (fine.std() + 1e-9) + 0.4 * mid / (mid.std() + 1e-9)) * 14
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), "L").convert("RGB").save(os.path.join(OUT, "felt.webp"), quality=78)
    print("felt", flush=True)


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    port = os.environ.get("PORT", "3007")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio"])
        for name, (w, h) in {"table": (1280, 720), "port": (420, 820)}.items():
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=2)
            pg.goto(f"http://localhost:{port}/play?g=neon-ace-holdem", wait_until="domcontentloaded", timeout=180000)
            pg.wait_for_function("() => !!window.__holdem", timeout=180000)
            pg.add_style_tag(content=HIDE)
            pg.wait_for_timeout(2500)
            pg.evaluate("window.__holdem.pace('relaxed')")
            pg.evaluate(f"window.__holdem.load({json.dumps(saved())})")
            pg.wait_for_timeout(2500)
            # pick a raise size so the slider and the gold button show
            pg.evaluate("""() => { const b = [...document.querySelectorAll('.hld-presets button')].find((x) => x.textContent === '¾ Pot'); if (b) b.click(); }""")
            pg.wait_for_timeout(700)
            pg.screenshot(path=os.path.join(SHOTS, f"{name}.png"))
            print("shot", name, flush=True)
            pg.close()
        b.close()


def font(size, bold=True):
    try:
        return ImageFont.truetype(BOLD if bold and BOLD else SANS, size)
    except Exception:
        return ImageFont.load_default()


def backdrop(w, h, seed=3):
    """a dark casino floor: a deep violet glow, pink and cyan neon haze, bokeh lights, a vignette"""
    img = Image.new("RGB", (w, h), (8, 6, 18))
    d = ImageDraw.Draw(img)
    for i in range(60, 0, -1):
        t = i / 60
        col = (int(14 + 34 * (1 - t)), int(10 + 20 * (1 - t)), int(30 + 60 * (1 - t)))
        rx, ry = w * 0.78 * t, h * 0.8 * t
        d.ellipse([w * 0.6 - rx, h * 0.55 - ry, w * 0.6 + rx, h * 0.55 + ry], fill=col)
    img = img.filter(ImageFilter.GaussianBlur(w / 30))
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([-w * 0.2, -h * 0.5, w * 0.5, h * 0.35], fill=(*PINK, 50))
    gd.ellipse([w * 0.55, -h * 0.45, w * 1.2, h * 0.3], fill=(*CYAN, 40))
    r = random.Random(seed)
    for _ in range(18):
        x, y, s = r.uniform(0, w), r.uniform(0, h * 0.6), r.uniform(w * 0.008, w * 0.035)
        c = r.choice([PINK, CYAN, GOLD])
        gd.ellipse([x - s, y - s, x + s, y + s], fill=(*c, r.randint(18, 50)))
    glow = glow.filter(ImageFilter.GaussianBlur(w / 70))
    img = Image.alpha_composite(img.convert("RGBA"), glow)
    v = Image.new("L", (w, h), 0)
    vd = ImageDraw.Draw(v)
    for i in range(40):
        t = i / 40
        vd.rectangle([w * 0.5 * t * 0.25, h * 0.5 * t * 0.25, w - w * 0.5 * t * 0.25, h - h * 0.5 * t * 0.25], outline=int(150 * (1 - t)))
    v = v.filter(ImageFilter.GaussianBlur(w / 25))
    img = Image.composite(Image.new("RGBA", (w, h), (0, 0, 0, 255)), img, v.point(lambda x: int(x * 0.85)))
    return img.convert("RGBA")


def rounded(im, rad):
    m = Image.new("L", im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, im.size[0] - 1, im.size[1] - 1], rad, fill=255)
    out = im.convert("RGBA"); out.putalpha(m)
    return out


def paste_shadowed(base, im, xy, angle=0.0, shadow=40):
    im = im.rotate(angle, resample=Image.BICUBIC, expand=True) if angle else im
    sh = Image.new("RGBA", (im.size[0] + shadow * 4, im.size[1] + shadow * 4), (0, 0, 0, 0))
    a = im.split()[3].point(lambda x: int(x * 0.75))
    sh.paste(Image.new("RGBA", im.size, (0, 0, 0, 255)), (shadow * 2, shadow * 2 + shadow // 2), a)
    sh = sh.filter(ImageFilter.GaussianBlur(shadow * 0.6))
    base.alpha_composite(sh, (int(xy[0] - shadow * 2), int(xy[1] - shadow * 2)))
    base.alpha_composite(im, (int(xy[0]), int(xy[1])))


def neon_text(base, xy, text, size, color, center=False):
    """text with a neon glow: a blurred coloured halo and a bright core"""
    f = font(int(size))
    d0 = ImageDraw.Draw(base)
    w = d0.textlength(text, font=f)
    x, y = (xy[0] - w / 2 if center else xy[0]), xy[1]
    halo = Image.new("RGBA", base.size, (0, 0, 0, 0))
    hd = ImageDraw.Draw(halo)
    hd.text((x, y), text, font=f, fill=(*color, 255))
    for rad, alpha in ((size * 0.28, 0.9), (size * 0.1, 1.0)):
        g = halo.filter(ImageFilter.GaussianBlur(rad))
        g.putalpha(g.split()[3].point(lambda v: int(v * alpha)))
        base.alpha_composite(g)
    core = tuple(int(c + (255 - c) * 0.55) for c in color)
    ImageDraw.Draw(base).text((x, y), text, font=f, fill=(*core, 255))
    return x + w


def title(base, x, y, size, center=False):
    d = ImageDraw.Draw(base)
    f = font(int(size))
    w1 = d.textlength("NEON ", font=f); w2 = d.textlength("ACE", font=f)
    x0 = x - (w1 + w2) / 2 if center else x
    neon_text(base, (x0, y), "NEON", size, PINK)
    neon_text(base, (x0 + w1, y), "ACE", size, CYAN)
    f2 = font(int(size * 0.48))
    w3 = d.textlength("HOLD'EM", font=f2)
    neon_text(base, (x0 + (w1 + w2 - w3) / 2 if center else x0, y + size * 1.08), "HOLD'EM", size * 0.48, GOLD)
    return y + size * 1.08 + size * 0.6


def pill(base, x, y, text, size, fill=GOLD, fg=(42, 26, 0)):
    d = ImageDraw.Draw(base)
    f = font(int(size), bold=False)
    w = d.textlength(text, font=f)
    pad = size * 0.6
    d.rounded_rectangle([x, y, x + w + pad * 2, y + size * 1.6], radius=int(size * 0.8), fill=fill)
    d.text((x + pad, y + size * 0.22), text, font=f, fill=fg)
    return x + w + pad * 2


def build():
    os.makedirs(OUT, exist_ok=True)
    tab = Image.open(os.path.join(SHOTS, "table.png")).convert("RGBA")
    port = Image.open(os.path.join(SHOTS, "port.png")).convert("RGBA")
    tw, th = tab.size
    low = rounded(tab.crop((int(tw * 0.008), int(th * 0.008), int(tw * 0.992), int(th * 0.992))), int(tw * 0.02))
    pw, ph = port.size
    plow = rounded(port.crop((int(pw * 0.01), int(ph * 0.08), int(pw * 0.99), int(ph * 0.99))), int(pw * 0.05))
    cyan = ((79, 227, 255), (4, 30, 40))

    c = backdrop(1280, 720)
    t = low.resize((int(low.size[0] * 0.27), int(low.size[1] * 0.27)), Image.LANCZOS)
    paste_shadowed(c, t, (590, 150), angle=-5, shadow=30)
    title(c, 60, 150, 104)
    pill(c, 66, 420, "TEXAS HOLD'EM POKER", 25)
    pill(c, 66, 472, "TOURNAMENTS · CASH GAMES", 25, *cyan)
    c.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=82)

    o = backdrop(1200, 630)
    t = low.resize((int(low.size[0] * 0.25), int(low.size[1] * 0.25)), Image.LANCZOS)
    paste_shadowed(o, t, (556, 130), angle=-5, shadow=28)
    title(o, 52, 120, 96)
    pill(o, 58, 372, "PLAY FREE ONLINE", 23)
    pill(o, 58, 422, "NO-LIMIT · POT-LIMIT · LIMIT", 23, *cyan)
    o.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=88)

    k = backdrop(600, 800, 5)
    pt = plow.resize((int(plow.size[0] * 0.4), int(plow.size[1] * 0.4)), Image.LANCZOS)
    paste_shadowed(k, pt, (300 - pt.size[0] / 2 + 8, 200), angle=-3, shadow=22)
    title(k, 300, 30, 82, center=True)
    k.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=82)

    q = backdrop(1000, 1500, 9)
    pt = plow.resize((int(plow.size[0] * 0.62), int(plow.size[1] * 0.62)), Image.LANCZOS)
    paste_shadowed(q, pt, (500 - pt.size[0] / 2 + 12, 440), angle=-3, shadow=34)
    y = title(q, 500, 60, 140, center=True)
    x = pill(q, 500 - 330, y + 40, "TEXAS HOLD'EM", 30)
    pill(q, x + 16, y + 40, "1200 EVENTS", 30, *cyan)
    q.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=82)
    print("built art", flush=True)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["felt", "capture", "build"]
    if "felt" in steps: felt()
    if "capture" in steps: capture()
    if "build" in steps: build()
