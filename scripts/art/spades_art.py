"""Spades Night key art, made from the real game: opens a match mid-hand through the dev hook (window.__spades.load)
and captures the table (headless Chrome, muted) into scripts/art/out/spades, then lays the captures out with the title
on a drawn club-room background into the card (600x800), cover (1280x720), poster (1000x1500) and og.jpg (1200x630).
Also draws the felt texture the table uses (felt.webp). No characters: cards, felt and copper only.

usage: PORT=3007 python scripts/art/spades_art.py [felt] [capture] [build]
"""
import json
import os
import random
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "spades-night")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "spades")
SERIF = next((f for f in ("C:/Windows/Fonts/timesbd.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf", "/Library/Fonts/Times New Roman Bold.ttf") if os.path.exists(f)), None)
SANS = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
COPPER = (240, 180, 138)

HIDE = """nextjs-portal, [data-nextjs-toast], [data-next-badge-root] { display: none !important; }
div.pointer-events-none.absolute.inset-x-0.top-0.z-30 { display: none !important; }
button[aria-label="Pause"] { display: none !important; }"""


def card(s, r): return s * 13 + r - 2  # suits: 0 spades, 1 hearts, 2 clubs, 3 diamonds; ranks 2..14 (Ace high)


def winner(plays):
    led = plays[0][1] // 13
    best = plays[0]
    for p in plays[1:]:
        bs, ps = best[1] // 13, p[1] // 13
        if (ps == 0 and bs != 0) or (ps == bs and p[1] % 13 > best[1] % 13): best = p
    return best[0]


def saved():
    """four tricks played; West led the Q♥, your partner followed, East trumped with the 5♠ — your turn, out of hearts"""
    me = [card(0, 14), card(0, 13), card(0, 11), card(0, 9), card(2, 14), card(2, 12), card(2, 10), card(3, 13), card(3, 8)]
    cur = [(1, card(1, 12)), (2, card(1, 4)), (3, card(0, 5))]
    used = set(me) | {c for _, c in cur}
    rest = [c for c in range(52) if c not in used]
    random.Random(11).shuffle(rest)
    # past tricks: four cards each, led in turn by the last winner; any legal-looking cards will do (they're gone)
    played, tricks, leader = [], [0, 0, 0, 0], 3
    pool = rest[:]
    for t in range(4):
        plays = []
        for k in range(4):
            s = (leader + k) % 4
            c = next(x for x in pool if x // 13 != 0)
            pool.remove(c)
            plays.append((s, c))
        w = winner(plays)
        tricks[w] += 1
        led = plays[0][1] // 13
        for s, c in plays: played.append({"seat": s, "card": c, "trick": t, "led": led})
        leader = w
    for s, c in cur: played.append({"seat": s, "card": c, "trick": 4, "led": 1})
    # the others' hands: what's left, 8 each
    hands = [me, pool[0:8], pool[8:16], pool[16:24]]
    assert len(pool) == 24, len(pool)
    bids = [{"n": 4, "nil": False, "blind": False}, {"n": 3, "nil": False, "blind": False}, {"n": 3, "nil": False, "blind": False}, {"n": 2, "nil": False, "blind": False}]
    hand = {"dealer": 3, "hands": hands, "phase": "play", "turn": 0, "bids": bids, "looked": [True] * 4, "swaps": [],
            "trick": [{"seat": s, "card": c} for s, c in cur], "leader": 1, "tricks": tricks, "broken": True, "played": played, "trickNo": 4, "last": None}
    rules = {"mode": "partners", "target": 500, "mercy": True, "bags": True, "nil": True, "blindNil": True, "exchange": True, "breakSpades": True, "twoClubs": False, "nilCounts": False, "tenFor200": False}
    match = {"rules": rules, "scores": [287, 241], "bags": [4, 2], "dealer": 3, "hands": [], "over": False, "winner": None}
    return {"kind": "club", "table": 14, "level": "medium", "partnerLevel": "hard", "rules": rules, "cast": ["omar", "ivy", "felix"], "room": 0, "match": match, "hand": hand, "started": 0}


def felt():
    """a seamless felt-fibre texture (grey, used in soft-light over the club colour)"""
    os.makedirs(OUT, exist_ok=True)
    n = 256
    r = np.random.default_rng(2026)
    base = r.normal(0, 1, (n, n))
    f = np.fft.fft2(base)
    ky, kx = np.meshgrid(np.fft.fftfreq(n), np.fft.fftfreq(n), indexing="ij")
    k = np.sqrt(kx ** 2 + ky ** 2) + 1e-6
    fine = np.real(np.fft.ifft2(f * (k > 0.18) * (k < 0.48)))
    mid = np.real(np.fft.ifft2(f * np.exp(-((k - 0.04) / 0.03) ** 2)))
    img = 0.7 * fine / (fine.std() + 1e-9) + 0.45 * mid / (mid.std() + 1e-9)
    img = 128 + img * 15
    im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), "L").convert("RGB")
    im.save(os.path.join(OUT, "felt.webp"), quality=78)
    print("felt", flush=True)


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    port = os.environ.get("PORT", "3007")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio"])
        for name, (w, h) in {"table": (1280, 720), "port": (420, 800)}.items():
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=2)
            pg.goto(f"http://localhost:{port}/play?g=spades-night", wait_until="domcontentloaded", timeout=180000)
            pg.wait_for_function("() => !!window.__spades", timeout=180000)
            pg.add_style_tag(content=HIDE)
            pg.wait_for_timeout(2500)
            pg.evaluate(f"window.__spades.load({json.dumps(saved())})")
            pg.wait_for_timeout(3000)
            pg.screenshot(path=os.path.join(SHOTS, f"{name}.png"))
            print("shot", name, flush=True)
            pg.close()
        b.close()


def font(size, serif=True):
    try:
        return ImageFont.truetype(SERIF if serif and SERIF else SANS, size)
    except Exception:
        return ImageFont.load_default()


def backdrop(w, h, seed=3):
    """a dark club room: a wine-red glow where the table is, warm copper lights, a vignette"""
    img = Image.new("RGB", (w, h), (14, 6, 8))
    d = ImageDraw.Draw(img)
    for i in range(60, 0, -1):
        t = i / 60
        col = (int(30 + 92 * (1 - t)), int(8 + 22 * (1 - t)), int(12 + 30 * (1 - t)))
        rx, ry = w * 0.75 * t, h * 0.8 * t
        d.ellipse([w * 0.62 - rx, h * 0.58 - ry, w * 0.62 + rx, h * 0.58 + ry], fill=col)
    img = img.filter(ImageFilter.GaussianBlur(w / 30))
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    r = random.Random(seed)
    for _ in range(16):
        x, y, s = r.uniform(0, w), r.uniform(0, h * 0.55), r.uniform(w * 0.01, w * 0.04)
        gd.ellipse([x - s, y - s, x + s, y + s], fill=(255, 186, 130, r.randint(18, 50)))
    glow = glow.filter(ImageFilter.GaussianBlur(w / 120))
    img = Image.alpha_composite(img.convert("RGBA"), glow)
    v = Image.new("L", (w, h), 0)
    vd = ImageDraw.Draw(v)
    for i in range(40):
        t = i / 40
        vd.rectangle([w * 0.5 * t * 0.25, h * 0.5 * t * 0.25, w - w * 0.5 * t * 0.25, h - h * 0.5 * t * 0.25], outline=int(150 * (1 - t)))
    v = v.filter(ImageFilter.GaussianBlur(w / 25))
    dark = Image.new("RGBA", (w, h), (0, 0, 0, 255))
    img = Image.composite(dark, img, v.point(lambda x: int(x * 0.9)))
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


def spade(d, cx, cy, s, fill):
    """a spade mark, s wide, centred"""
    pts = []
    for i in range(64):
        a = i / 64 * 2 * np.pi
        # a heart-like curve turned upside down
        x = 16 * np.sin(a) ** 3
        y = -(13 * np.cos(a) - 5 * np.cos(2 * a) - 2 * np.cos(3 * a) - np.cos(4 * a))
        pts.append((cx + x * s / 34, cy - y * s / 34 - s * 0.1))
    d.polygon(pts, fill=fill)
    d.polygon([(cx, cy + s * 0.05), (cx - s * 0.2, cy + s * 0.55), (cx + s * 0.2, cy + s * 0.55)], fill=fill)


def title(base, x, y, size, center=False):
    d = ImageDraw.Draw(base)
    f1, f2 = font(int(size)), font(int(size * 0.42))
    t1, t2 = "SPADES", "N I G H T"
    w1 = d.textlength(t1, font=f1); w2 = d.textlength(t2, font=f2)
    x1 = x - w1 / 2 if center else x
    x2 = x - w2 / 2 if center else x + (w1 - w2) / 2
    d.text((x1, y + size * 0.06), t1, font=f1, fill=(20, 6, 8))
    grad = Image.new("RGBA", base.size, (0, 0, 0, 0))
    ImageDraw.Draw(grad).text((x1, y), t1, font=f1, fill=(255, 255, 255, 255))
    mask = grad.split()[3]
    cop = Image.new("RGBA", base.size)
    cd = ImageDraw.Draw(cop)
    top, bot = y, y + size
    for yy in range(int(top), int(bot) + 1):
        t = (yy - top) / max(1, bot - top)
        cd.line([(0, yy), (base.size[0], yy)], fill=(int(255 - 15 * t), int(232 - 82 * t), int(206 - 120 * t)))
    base.paste(cop, (0, 0), mask)
    ly = y + size * 1.12
    d.line([(x2 - size * 0.55, ly + size * 0.22), (x2 - size * 0.14, ly + size * 0.22)], fill=COPPER, width=max(2, int(size / 30)))
    d.line([(x2 + w2 + size * 0.14, ly + size * 0.22), (x2 + w2 + size * 0.55, ly + size * 0.22)], fill=COPPER, width=max(2, int(size / 30)))
    d.text((x2, ly), t2, font=f2, fill=COPPER)
    return ly + size * 0.5


def pill(base, x, y, text, size, fill=(240, 180, 138), fg=(42, 19, 6)):
    d = ImageDraw.Draw(base)
    f = font(int(size), serif=False)
    w = d.textlength(text, font=f)
    pad = size * 0.6
    d.rounded_rectangle([x, y, x + w + pad * 2, y + size * 1.6], radius=int(size * 0.8), fill=fill)
    d.text((x + pad, y + size * 0.22), text, font=f, fill=fg)
    return x + w + pad * 2


def build():
    os.makedirs(OUT, exist_ok=True)
    tab = Image.open(os.path.join(SHOTS, "table.png")).convert("RGBA")   # 2560 x 1440
    port = Image.open(os.path.join(SHOTS, "port.png")).convert("RGBA")  # 840 x 1600
    tw, th = tab.size
    low = rounded(tab.crop((int(tw * 0.012), int(th * 0.012), int(tw * 0.988), int(th * 0.99))), int(tw * 0.02))
    pw, ph = port.size
    plow = rounded(port.crop((int(pw * 0.012), int(ph * 0.012), int(pw * 0.988), int(ph * 0.99))), int(pw * 0.05))
    pmid = rounded(port.crop((int(pw * 0.012), int(ph * 0.2), int(pw * 0.988), int(ph * 0.99))), int(pw * 0.05))
    mint = ((120, 220, 170), (6, 40, 26))

    c = backdrop(1280, 720)
    t = low.resize((int(low.size[0] * 0.27), int(low.size[1] * 0.27)), Image.LANCZOS)
    paste_shadowed(c, t, (590, 150), angle=-5, shadow=30)
    title(c, 64, 170, 104)
    pill(c, 70, 420, "CLASSIC SPADES", 25)
    pill(c, 70, 472, "PLAY WITH A PARTNER", 25, *mint)
    c.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=82)

    o = backdrop(1200, 630)
    t = low.resize((int(low.size[0] * 0.25), int(low.size[1] * 0.25)), Image.LANCZOS)
    paste_shadowed(o, t, (556, 132), angle=-5, shadow=28)
    title(o, 56, 140, 96)
    pill(o, 62, 376, "PLAY FREE ONLINE", 23)
    pill(o, 62, 426, "BID · NIL · BAGS", 23, *mint)
    o.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=88)

    k = backdrop(600, 800, 5)
    pt = pmid.resize((int(pmid.size[0] * 0.46), int(pmid.size[1] * 0.46)), Image.LANCZOS)
    paste_shadowed(k, pt, (300 - pt.size[0] / 2 + 8, 200), angle=-3, shadow=22)
    title(k, 300, 40, 92, center=True)
    k.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=82)

    q = backdrop(1000, 1500, 9)
    pt = plow.resize((int(plow.size[0] * 0.66), int(plow.size[1] * 0.66)), Image.LANCZOS)
    paste_shadowed(q, pt, (500 - pt.size[0] / 2 + 12, 405), angle=-3, shadow=34)
    y = title(q, 500, 70, 150, center=True)
    x = pill(q, 500 - 300, y + 34, "CLASSIC SPADES", 30)
    pill(q, x + 16, y + 34, "1200 TABLES", 30, *mint)
    q.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=82)
    print("built art", flush=True)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["felt", "capture", "build"]
    if "felt" in steps: felt()
    if "capture" in steps: capture()
    if "build" in steps: build()
