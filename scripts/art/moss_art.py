"""Mossblade key art, made from the real game: captures a few forests (headless Chrome on the GPU, muted) at each art
size with only the game canvas showing — Pip runs the stage by himself for a while and is caught mid-air in a
dash-slash — then lays a pixel-perfect title (the game's own 5x7 bitmap font, outlined, with a drop shadow and a
two-tone fill) and a tag line on top: card.webp (600x800), cover.webp (1280x720), poster.webp (1000x1500) and
og.jpg (1200x630), plus the small cover and poster.

usage: PORT=3000 python scripts/art/moss_art.py [capture] [build]
"""
import os
import re
import sys

from PIL import Image, ImageDraw, ImageEnhance

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "mossblade")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "moss")
# Mossy Woods, Canopy Heights, the Mushroom Grove and Cherry Blossom Hill
SIZES = {"cover": (1280, 720, 4), "og": (1200, 630, 160), "card": (600, 800, 54), "poster": (1000, 1500, 712)}

ONLY_CANVAS = """() => { document.body.style.visibility = 'hidden';
  const st = document.createElement('style'); st.textContent = 'nextjs-portal, [data-nextjs-toast] { display: none !important; }'; document.head.appendChild(st);
  const c = [...document.querySelectorAll('canvas')].find((x) => x.style.imageRendering === 'pixelated' && x.width > 100);
  if (c) c.style.visibility = 'visible'; }"""

# let Pip run the stage, then catch him in the air mid dash-slash
POSE = """async () => {
  const s = window.__moss, w = s.world, P = w.P;
  for (let i = 0; i < 900; i++) { await new Promise((r) => setTimeout(r, 16)); if (!P.ground && P.trail.length > 3 && P.vy < 60) break; }
  s.pause(true);
  s.fx.texts.length = 0;
  // frame Pip big, beside the title: right of it on wide art, under it on tall art
  const vw = s.r.bw, vh = s.r.bh, tall = vh > vw, z = tall ? 1.55 : 1.75;
  s.cam.zoom = z; s.cam.ox = 0; s.cam.oy = 0;
  s.cam.x = P.x - (tall ? 0 : vw * 0.2 / z); s.cam.y = P.y - 8 - (tall ? vh * 0.16 / z : 0);
  return { x: Math.round(P.x / 16), air: !P.ground };
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    port = os.environ.get("PORT", "3000")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--enable-gpu-rasterization", "--use-angle=d3d11"])
        for name, (w, h, stage) in SIZES.items():
            pg = b.new_page(viewport={"width": w // 2, "height": h // 2}, device_scale_factor=2)
            pg.goto(f"http://localhost:{port}/play?g=mossblade", wait_until="domcontentloaded", timeout=180000)
            pg.wait_for_function("window.__moss && window.__moss.world", timeout=180000)
            pg.wait_for_timeout(2500)
            pg.locator("button", has_text=re.compile(r"PLAY|CONTINUE")).first.click()
            pg.evaluate("(n) => { const s = window.__moss; s.start(n); s.autopilot(true); }", stage)
            pg.wait_for_function("window.__moss.phase === 'play'", timeout=60000)
            pg.wait_for_timeout(5000)
            print(name, pg.evaluate(POSE), flush=True)
            pg.evaluate(ONLY_CANVAS)
            pg.wait_for_timeout(400)
            pg.screenshot(path=os.path.join(SHOTS, f"{name}.png"))
            pg.close()
        b.close()


def _glyphs():
    src = open(os.path.join(ROOT, "src", "moss", "font.ts"), encoding="utf8").read()
    return {m.group(1): m.group(2) for m in re.finditer(r'"?(.)"?: "([01]{35})"', src)}


GLYPH = _glyphs()


def pixel_text(text, px, fill_top, fill_bottom, outline=(36, 14, 10), shadow=True):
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
    a = pixel_text("MOSS", 10, (200, 255, 170), (90, 210, 80), outline=(8, 30, 14))
    b = pixel_text("BLADE", 10, (255, 240, 150), (255, 190, 60), outline=(8, 30, 14))
    k = width / a.width
    a = a.resize((int(a.width * k), int(a.height * k)), Image.NEAREST)
    b = b.resize((int(b.width * k), int(b.height * k)), Image.NEAREST)
    im = Image.new("RGBA", (max(a.width, b.width), a.height + b.height - int(14 * k)), (0, 0, 0, 0))
    im.alpha_composite(a, ((im.width - a.width) // 2, 0))
    im.alpha_composite(b, ((im.width - b.width) // 2, a.height - int(14 * k)))
    return im


def shade_band(im, top, bottom, strength=0.7):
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
            d.line([(0, y), (w, y)], fill=(4, 20, 10, int(255 * k)))
    out = im.convert("RGBA")
    out.alpha_composite(ov)
    return out


def build():
    os.makedirs(OUT, exist_ok=True)
    for name, (w, h, _) in SIZES.items():
        shot = Image.open(os.path.join(SHOTS, f"{name}.png")).convert("RGB").resize((w, h), Image.NEAREST)
        shot = ImageEnhance.Color(shot).enhance(1.1)
        tall = h > w
        im = shade_band(shot, 0.38 if tall else 0.46, 0.2 if tall else 0.0, 0.72)
        lg = logo(int(w * (0.64 if tall else 0.38)))
        im.alpha_composite(lg, ((w - lg.width) // 2 if tall else int(w * 0.04), int(h * (0.05 if tall else 0.07))))
        tag = pixel_text("DASH · SLASH · 1000 STAGES", max(2, int(w / 300)), (255, 255, 255), (210, 255, 200), outline=(8, 30, 14))
        band = Image.new("RGBA", (w, tag.height + int(h * 0.02)), (4, 20, 10, 205))
        ImageDraw.Draw(band).line([(0, 0), (w, 0)], fill=(138, 255, 106, 255), width=max(2, w // 400))
        band.alpha_composite(tag, ((w - tag.width) // 2, int(h * 0.01)))
        im.alpha_composite(band, (0, h - band.height))
        out = im.convert("RGB")
        if name == "og":
            out.save(os.path.join(OUT, "og.jpg"), quality=88)
        else:
            out.save(os.path.join(OUT, f"{name}.webp"), quality=82)
        print("wrote", name, out.size)
    # the small sizes the site uses for cards and lists
    for big, small, size in (("cover", "cover-sm", (640, 360)), ("poster", "poster-sm", (640, 960))):
        Image.open(os.path.join(OUT, f"{big}.webp")).resize(size, Image.LANCZOS).save(os.path.join(OUT, f"{small}.webp"), quality=80)
        print("wrote", small, size)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps:
        capture()
    if "build" in steps:
        build()
