"""Pixel Snake Saga key art, made from the real game: captures arenas from a few lands (headless Chrome, muted, the
player's snake on autopilot) at each art size with only the game canvas showing, then lays a pixel-perfect title
(the game's own 5x7 bitmap font, drawn with an outline, a drop shadow and a two-tone fill) and a tag line on top:
card.webp (600x800), cover.webp (1280x720), poster.webp (1000x1500) and og.jpg (1200x630).

usage: PORT=3000 python scripts/art/snake_art.py [capture] [build]
"""
import os
import sys

from PIL import Image, ImageDraw, ImageEnhance

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "pixel-snake-saga")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "saga")
# the arenas used: Candy Kingdom, Coral Shallows, Sky Isles, Neon Arcade City, Dragon's Crown (a Warden fight)
SIZES = {"cover": (1280, 720, 363), "og": (1200, 630, 163), "card": (600, 800, 613), "poster": (1000, 1500, 163)}

ONLY_CANVAS = """() => { document.body.style.visibility = 'hidden';
  const st = document.createElement('style'); st.textContent = 'nextjs-portal, [data-nextjs-toast] { display: none !important; }'; document.head.appendChild(st);
  const c = [...document.querySelectorAll('canvas')].find((x) => x.style.imageRendering === 'pixelated');
  if (c) c.style.visibility = 'visible'; }"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    port = os.environ.get("PORT", "3000")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio"])
        for name, (w, h, stage) in SIZES.items():
            pg = b.new_page(viewport={"width": w // 2, "height": h // 2}, device_scale_factor=2)
            pg.goto(f"http://localhost:{port}/play?g=pixel-snake-saga", wait_until="domcontentloaded", timeout=180000)
            pg.wait_for_function("window.__saga && window.__saga.world", timeout=180000)
            pg.wait_for_timeout(2500)
            pg.locator("button", has_text="PLAY").first.click()
            pg.evaluate("(n) => { const s = window.__saga; s.autopilot(true); s.start(n); setInterval(() => { s.world.immortal = true; }, 200); }", stage)
            pg.wait_for_function("window.__saga.phase === 'play'", timeout=60000)
            pg.wait_for_timeout(9000)
            pg.evaluate("() => { window.__saga.r.banner = null; }")
            pg.evaluate(ONLY_CANVAS)
            pg.wait_for_timeout(300)
            pg.screenshot(path=os.path.join(SHOTS, f"{name}.png"))
            pg.close()
        b.close()


# the game's 5x7 bitmap font, read from src/saga/font.ts
def _glyphs():
    import re
    src = open(os.path.join(ROOT, "src", "saga", "font.ts"), encoding="utf8").read()
    return {m.group(1): m.group(2) for m in re.finditer(r'"?(.)"?: "([01]{35})"', src)}


GLYPH = _glyphs()


def pixel_text(text, px, fill_top, fill_bottom, outline=(20, 12, 36), shadow=True):
    """a line in the bitmap font: each font pixel = px x px, with a dark outline, a one-pixel drop and a two-tone fill"""
    text = text.upper()
    cols = len(text) * 6 - 1
    w, h = (cols + 4) * px, (7 + 5) * px
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    def put(ox, oy, color):
        for i, ch in enumerate(text):
            g = GLYPH.get(ch, GLYPH.get(" ", "0" * 35))
            for y in range(7):
                for x in range(5):
                    if g[y * 5 + x] == "1":
                        c = color(y) if callable(color) else color
                        if c is None:
                            continue
                        X, Y = (2 + i * 6 + x + ox) * px, (2 + y + oy) * px
                        d.rectangle([X, Y, X + px - 1, Y + px - 1], fill=c)
    ring = ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (1, 1), (-1, 1), (1, -1))
    if shadow:
        for dx, dy in ring:
            put(dx, dy + 1, outline)
        put(0, 1, tuple(max(0, int(v * 0.5)) for v in fill_bottom))
    for dx, dy in ring:
        put(dx, dy, outline)
    put(0, 0, lambda y: fill_top if y < 4 else fill_bottom)
    put(0, 0, lambda y: tuple(min(255, int(v + (255 - v) * 0.55)) for v in fill_top) if y == 0 else None)
    return im


def logo(width):
    a = pixel_text("PIXEL", 10, (255, 236, 120), (255, 176, 58))
    b = pixel_text("SNAKE SAGA", 10, (170, 255, 220), (90, 220, 170))
    k = width / b.width
    a = a.resize((int(a.width * k), int(a.height * k)), Image.NEAREST)
    b = b.resize((int(b.width * k), int(b.height * k)), Image.NEAREST)
    im = Image.new("RGBA", (max(a.width, b.width), a.height + b.height - int(14 * k)), (0, 0, 0, 0))
    im.alpha_composite(a, ((im.width - a.width) // 2, 0))
    im.alpha_composite(b, ((im.width - b.width) // 2, a.height - int(14 * k)))
    return im


def shade_band(im, top, bottom, strength=0.7):
    """darken the top and/or bottom so the title and the tag read"""
    w, h = im.size
    ov = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for y in range(h):
        k = 0.0
        if top and y < h * top:
            k = max(k, (1 - y / (h * top)) * strength)
        if bottom and y > h * (1 - bottom):
            k = max(k, (y - h * (1 - bottom)) / (h * bottom) * strength)
        if k > 0:
            d.line([(0, y), (w, y)], fill=(16, 8, 30, int(255 * k)))
    out = im.convert("RGBA")
    out.alpha_composite(ov)
    return out


def chip(canvas, text, cx, y, px):
    t = pixel_text(text, px, (255, 255, 255), (220, 230, 255), depth=0)
    pad = px * 3
    w, h = t.width + pad * 2, t.height + pad
    box = Image.new("RGBA", (w, h), (20, 12, 36, 220))
    ImageDraw.Draw(box).rectangle([0, 0, w - 1, h - 1], outline=(122, 255, 201, 255), width=max(2, px // 2))
    box.alpha_composite(t, (pad, pad // 2))
    canvas.alpha_composite(box, (int(cx - w / 2), int(y)))


def build():
    os.makedirs(OUT, exist_ok=True)
    for name, (w, h, _) in SIZES.items():
        shot = Image.open(os.path.join(SHOTS, f"{name}.png")).convert("RGB").resize((w, h), Image.NEAREST)
        shot = ImageEnhance.Color(shot).enhance(1.12)
        tall = h > w
        im = shade_band(shot, 0.42 if tall else 0.5, 0.22 if tall else 0.0, 0.78)
        lg = logo(int(w * (0.82 if tall else 0.52)))
        im.alpha_composite(lg, ((w - lg.width) // 2 if tall else int(w * 0.04), int(h * (0.05 if tall else 0.08))))
        tag = pixel_text("20 LANDS · 1000 STAGES · BOSSES", max(2, int(w / 300)), (255, 255, 255), (200, 230, 255))
        band = Image.new("RGBA", (w, tag.height + int(h * 0.02)), (16, 8, 30, 200))
        ImageDraw.Draw(band).line([(0, 0), (w, 0)], fill=(122, 255, 201, 255), width=max(2, w // 400))
        band.alpha_composite(tag, ((w - tag.width) // 2, int(h * 0.01)))
        im.alpha_composite(band, (0, h - band.height))
        out = im.convert("RGB")
        if name == "og":
            out.save(os.path.join(OUT, "og.jpg"), quality=88)
        else:
            out.save(os.path.join(OUT, f"{name}.webp"), quality=82)
        print("wrote", name, out.size)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps:
        capture()
    if "build" in steps:
        build()
