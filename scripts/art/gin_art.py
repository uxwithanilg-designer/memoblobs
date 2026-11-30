"""Gin Rummy Lounge key art, made from the real game: puts a hand on the table through the dev hook
(window.__ginTable.load) and captures the table (headless Chrome, muted) into scripts/art/out/gin, then lays the
captures out with the title on a drawn felt-and-lamplight background into the card (600x800), cover (1280x720),
poster (1000x1500) and og.jpg (1200x630). No characters: cards, felt and gold only.

usage: PORT=3007 python scripts/art/gin_art.py [capture] [build]
"""
import json
import os
import random
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "gin-rummy-lounge")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "gin")
SERIF = next((f for f in ("C:/Windows/Fonts/timesbd.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf", "/Library/Fonts/Times New Roman Bold.ttf") if os.path.exists(f)), None)
SANS = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
GOLD = (233, 196, 106)

HIDE = """nextjs-portal, [data-nextjs-toast], [data-next-badge-root] { display: none !important; }
div.pointer-events-none.absolute.inset-x-0.top-0.z-30 { display: none !important; }
button[aria-label="Pause"] { display: none !important; }"""


def card(s, r): return s * 13 + r - 1


def state():
    """a hand one discard from Gin: A-2-3♣, 7-8-9-10♥, Q♠ Q♣ Q♦ and the K♦ to throw"""
    me = [card(2, 1), card(2, 2), card(2, 3), card(1, 7), card(1, 8), card(1, 9), card(1, 10), card(0, 12), card(2, 12), card(3, 12), card(3, 13)]
    pile = [card(0, 9), card(3, 4), card(0, 5)]
    rest = [c for c in range(52) if c not in me and c not in pile]
    random.Random(7).shuffle(rest)
    opp = rest[:10]
    deck = rest[10:]
    return {"deck": deck, "pile": pile, "hands": [me, opp], "dealer": 1, "turn": 0, "phase": "discard", "offer": 0, "stockOnly": False,
            "took": None, "upcard": pile[0], "limit": 10, "double": False, "turns": 8, "history": [], "result": None}


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    port = os.environ.get("PORT", "3007")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio"])
        for name, (w, h) in {"table": (1280, 720), "port": (420, 780)}.items():
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=2)
            pg.goto(f"http://localhost:{port}/play?g=gin-rummy-lounge", wait_until="domcontentloaded", timeout=180000)
            pg.wait_for_function("() => !!window.__gin", timeout=180000)
            pg.add_style_tag(content=HIDE)
            pg.wait_for_timeout(2500)
            pg.evaluate("window.__gin.start(5)")
            pg.wait_for_function("() => !!window.__ginTable", timeout=60000)
            pg.wait_for_timeout(4500)
            pg.evaluate(f"window.__ginTable.load({json.dumps(state())})")
            pg.wait_for_timeout(2200)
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
    """a dark lamp-lit room with a felt glow and a few soft bokeh lights"""
    img = Image.new("RGB", (w, h), (14, 12, 9))
    d = ImageDraw.Draw(img)
    for i in range(60, 0, -1):
        t = i / 60
        col = (int(16 + 8 * (1 - t)), int(60 + 70 * (1 - t)), int(40 + 46 * (1 - t)))
        rx, ry = w * 0.75 * t, h * 0.8 * t
        d.ellipse([w * 0.62 - rx, h * 0.58 - ry, w * 0.62 + rx, h * 0.58 + ry], fill=col)
    img = img.filter(ImageFilter.GaussianBlur(w / 30))
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    r = random.Random(seed)
    for _ in range(14):
        x, y, s = r.uniform(0, w), r.uniform(0, h * 0.55), r.uniform(w * 0.01, w * 0.04)
        gd.ellipse([x - s, y - s, x + s, y + s], fill=(255, 214, 140, r.randint(20, 55)))
    glow = glow.filter(ImageFilter.GaussianBlur(w / 120))
    img = Image.alpha_composite(img.convert("RGBA"), glow)
    # a vignette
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


def title(base, x, y, size, center=False):
    d = ImageDraw.Draw(base)
    f1, f2 = font(int(size)), font(int(size * 0.42))
    t1, t2 = "GIN RUMMY", "L O U N G E"
    w1 = d.textlength(t1, font=f1); w2 = d.textlength(t2, font=f2)
    x1 = x - w1 / 2 if center else x
    x2 = x - w2 / 2 if center else x + (w1 - w2) / 2
    # gold text with a dark drop
    for dx, dy in ((0, size * 0.06),):
        d.text((x1 + dx, y + dy), t1, font=f1, fill=(20, 12, 4))
    grad = Image.new("RGBA", base.size, (0, 0, 0, 0))
    gd = ImageDraw.Draw(grad)
    gd.text((x1, y), t1, font=f1, fill=(255, 255, 255, 255))
    mask = grad.split()[3]
    gold = Image.new("RGBA", base.size)
    gdraw = ImageDraw.Draw(gold)
    top, bot = y, y + size
    for yy in range(int(top), int(bot) + 1):
        t = (yy - top) / max(1, bot - top)
        c = (int(255 - 40 * t), int(236 - 70 * t), int(170 - 90 * t))
        gdraw.line([(0, yy), (base.size[0], yy)], fill=c)
    base.paste(gold, (0, 0), mask)
    ly = y + size * 1.12
    d.line([(x2 - size * 0.5, ly + size * 0.22), (x2 - size * 0.12, ly + size * 0.22)], fill=GOLD, width=max(2, int(size / 30)))
    d.line([(x2 + w2 + size * 0.12, ly + size * 0.22), (x2 + w2 + size * 0.5, ly + size * 0.22)], fill=GOLD, width=max(2, int(size / 30)))
    d.text((x2, ly), t2, font=f2, fill=GOLD)
    return ly + size * 0.5


def pill(base, x, y, text, size, fill=(233, 196, 106), fg=(38, 26, 6)):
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
    port = Image.open(os.path.join(SHOTS, "port.png")).convert("RGBA")  # 860 x 1520
    tw, th = tab.size
    # landscape: the piles, the buttons and your hand (the lower two thirds of the table)
    low = rounded(tab.crop((int(tw * 0.012), int(th * 0.26), int(tw * 0.988), int(th * 0.99))), int(tw * 0.02))
    pw, ph = port.size
    # portrait: from the piles down to the hand
    plow = rounded(port.crop((int(pw * 0.012), int(ph * 0.29), int(pw * 0.988), int(ph * 0.985))), int(pw * 0.05))

    # cover 1280x720
    c = backdrop(1280, 720)
    t = low.resize((int(low.size[0] * 0.33), int(low.size[1] * 0.33)), Image.LANCZOS)
    paste_shadowed(c, t, (610, 180), angle=-5, shadow=30)
    title(c, 60, 160, 86)
    pill(c, 66, 392, "CLASSIC CARD GAME", 25)
    pill(c, 66, 444, "EASY · MEDIUM · HARD", 25, (90, 200, 180), (6, 35, 31))
    c.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=82)
    # og 1200x630
    o = backdrop(1200, 630)
    t = low.resize((int(low.size[0] * 0.31), int(low.size[1] * 0.31)), Image.LANCZOS)
    paste_shadowed(o, t, (566, 150), angle=-5, shadow=28)
    title(o, 52, 140, 80)
    pill(o, 58, 352, "PLAY FREE ONLINE", 23)
    pill(o, 58, 402, "KNOCK · GIN · UNDERCUT", 23, (90, 200, 180), (6, 35, 31))
    o.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=88)
    # card 600x800
    k = backdrop(600, 800, 5)
    pt = plow.resize((int(plow.size[0] * 0.6), int(plow.size[1] * 0.6)), Image.LANCZOS)
    paste_shadowed(k, pt, (300 - pt.size[0] / 2 + 8, 205), angle=-3, shadow=22)
    title(k, 300, 42, 74, center=True)
    k.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=82)
    # poster 1000x1500
    q = backdrop(1000, 1500, 9)
    pt = plow.resize((int(plow.size[0] * 1.0), int(plow.size[1] * 1.0)), Image.LANCZOS)
    paste_shadowed(q, pt, (500 - pt.size[0] / 2 + 12, 400), angle=-3, shadow=34)
    y = title(q, 500, 78, 124, center=True)
    x = pill(q, 500 - 318, y + 34, "CLASSIC GIN RUMMY", 30)
    pill(q, x + 16, y + 34, "1200 TABLES", 30, (90, 200, 180), (6, 35, 31))
    q.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=82)
    print("built art", flush=True)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
