"""Silkweb Spider Solitaire key art, made from the real game: starts a level through the dev hook, plays the deal's
proven solution part-way (window.__spiderBoard.auto) and captures the table (headless Chrome, muted) into
scripts/art/out/spider, then lays the captures out with the title on a drawn midnight background into the card
(600x800), cover (1280x720), poster (1000x1500) and og.jpg (1200x630). No characters: cards, velvet and silver only.

usage: PORT=3007 python scripts/art/spider_art.py [capture] [build]
"""
import json
import os
import random
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "silkweb-spider-solitaire")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "spider")
SERIF = next((f for f in ("C:/Windows/Fonts/timesbd.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf", "/Library/Fonts/Times New Roman Bold.ttf") if os.path.exists(f)), None)
SANS = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
GOLD = (178, 214, 250)

HIDE = """nextjs-portal, [data-nextjs-toast], [data-next-badge-root] { display: none !important; }
div.pointer-events-none.absolute.inset-x-0.top-0.z-30 { display: none !important; }
button[aria-label="Pause"] { display: none !important; }"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    port = os.environ.get("PORT", "3007")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio"])
        for name, (w, h), steps in (("table", (1280, 720), 64), ("port", (420, 780), 52)):
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=2)
            pg.goto(f"http://localhost:{port}/play?g=silkweb-spider-solitaire", wait_until="domcontentloaded", timeout=300000)
            pg.wait_for_function("() => !!window.__spider", timeout=300000)
            pg.add_style_tag(content=HIDE)
            pg.wait_for_timeout(2500)
            pg.evaluate("window.__spider.start(201)")
            pg.wait_for_function("() => !!window.__spiderBoard", timeout=60000)
            pg.wait_for_timeout(3500)
            pg.evaluate("window.__spiderBoard.auto(120)")
            # stop at a rich moment: long runs built, a run or two finished
            for _ in range(240):  # up to two minutes
                if pg.evaluate("window.__spiderBoard.game().moves") >= steps: break
                pg.wait_for_timeout(500)
            pg.evaluate("window.__spiderBoard.stop()")
            pg.wait_for_timeout(1800)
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
        col = (int(14 + 18 * (1 - t)), int(26 + 46 * (1 - t)), int(48 + 80 * (1 - t)))
        rx, ry = w * 0.75 * t, h * 0.8 * t
        d.ellipse([w * 0.62 - rx, h * 0.58 - ry, w * 0.62 + rx, h * 0.58 + ry], fill=col)
    img = img.filter(ImageFilter.GaussianBlur(w / 30))
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    r = random.Random(seed)
    for _ in range(14):
        x, y, s = r.uniform(0, w), r.uniform(0, h * 0.55), r.uniform(w * 0.01, w * 0.04)
        gd.ellipse([x - s, y - s, x + s, y + s], fill=(170, 210, 255, r.randint(18, 50)))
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
    t1, t2 = "SPIDER", "S O L I T A I R E"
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
        c = (int(250 - 60 * t), int(252 - 40 * t), int(255 - 10 * t))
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
    # landscape: the columns under the top bar
    low = rounded(tab.crop((int(tw * 0.004), int(th * 0.06), int(tw * 0.996), int(th * 0.99))), int(tw * 0.02))
    pw, ph = port.size
    # portrait: the columns down to the bottom band
    plow = rounded(port.crop((int(pw * 0.012), int(ph * 0.12), int(pw * 0.988), int(ph * 0.985))), int(pw * 0.05))

    # cover 1280x720
    c = backdrop(1280, 720)
    t = low.resize((int(low.size[0] * 0.33), int(low.size[1] * 0.33)), Image.LANCZOS)
    paste_shadowed(c, t, (610, 180), angle=-5, shadow=30)
    title(c, 60, 160, 86)
    pill(c, 66, 392, "1 · 2 · 4 SUITS", 25, (178, 214, 250), (10, 24, 48))
    pill(c, 66, 444, "EVERY DEAL WINNABLE", 25, (255, 233, 168), (48, 34, 6))
    c.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=82)
    # og 1200x630
    o = backdrop(1200, 630)
    t = low.resize((int(low.size[0] * 0.31), int(low.size[1] * 0.31)), Image.LANCZOS)
    paste_shadowed(o, t, (566, 150), angle=-5, shadow=28)
    title(o, 52, 140, 80)
    pill(o, 58, 352, "PLAY FREE ONLINE", 23, (178, 214, 250), (10, 24, 48))
    pill(o, 58, 402, "1 · 2 · 4 SUITS", 23, (255, 233, 168), (48, 34, 6))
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
    x = pill(q, 500 - 300, y + 34, "EVERY DEAL WINNABLE", 30, (178, 214, 250), (10, 24, 48))
    pill(q, x + 16, y + 34, "1200 LEVELS", 30, (255, 233, 168), (48, 34, 6))
    q.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=82)
    print("built art", flush=True)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
