"""Chomp Reef 3D key art, made from the real game: captures a few seas (headless Chrome, muted) at each art size with
only the game canvas showing — the player's fish played by the autopilot for a while, then framed close in a
three-quarter cinematic shot — and lays a pixel-perfect title (the game's 5x7 bitmap font, outlined, with a drop
shadow and a two-tone fill) and a tag line on top: card.webp (600x800), cover.webp (1280x720), poster.webp
(1000x1500), og.jpg (1200x630), and the small cover and poster.

usage: PORT=3000 python scripts/art/reef_art.py [capture] [build]
"""
import os
import re
import sys

from PIL import Image, ImageDraw, ImageEnhance

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "chomp-reef")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "reef")
# the Coral Garden, the Sunny Lagoon, Jellyfish Lake and the Neon Night Reef
SIZES = {"cover": (1280, 720, 52), "og": (1200, 630, 2), "card": (600, 800, 404), "poster": (1000, 1500, 556)}

ONLY_CANVAS = """() => { document.body.style.visibility = 'hidden';
  const st = document.createElement('style'); st.textContent = 'nextjs-portal, [data-nextjs-toast] { display: none !important; }'; document.head.appendChild(st);
  const c = [...document.querySelectorAll('canvas')].find((x) => x.style.imageRendering === 'pixelated' && x.width > 60);
  if (c) c.style.visibility = 'visible'; }"""

FRAME = """(k) => {
  const s = window.__reef, w = s.world, P = w.player;
  s.pause(true);
  for (const t of s.r.texts) { t.on = false; t.s.visible = false; }
  const aspect = s.r.aspect;
  // compose: the fish just above the reef, a few of its neighbours round it
  P.y = Math.min(-4, w.floor(P.x) + (aspect < 1 ? 6 : 5));
  const near = w.fish.filter((f) => f.alive && f !== (w.boss && w.boss.f)).sort((a, b) => Math.abs(a.x - P.x) - Math.abs(b.x - P.x)).slice(0, 12);
  near.forEach((f, i) => { const a = i * 2.4; f.x = P.x + Math.cos(a) * (4 + (i % 4) * 2.2) * (aspect < 1 ? 0.6 : 1.3); f.y = Math.min(-2, Math.max(w.floor(f.x) + 1.5, P.y + Math.sin(a) * (2.5 + (i % 3) * 1.5))); f.yaw = Math.cos(a) > 0 ? Math.PI : 0; });
  const units = (aspect < 1 ? 7.5 : 6) + P.size * 1.6;
  const dist = units / Math.min(1, aspect) / (2 * Math.tan((s.cam.fov * Math.PI) / 360));
  s.cam.cut(P.x + (aspect < 1 ? 0 : P.face * 2.2), P.y + (aspect < 1 ? -1.5 : 0.6), dist, 0.38 * k, 0.12);
  return { size: P.size, x: P.x, y: P.y };
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    port = os.environ.get("PORT", "3000")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        for name, (w, h, stage) in SIZES.items():
            pg = b.new_page(viewport={"width": w // 2, "height": h // 2}, device_scale_factor=2)
            pg.goto(f"http://localhost:{port}/play?g=chomp-reef", wait_until="domcontentloaded", timeout=180000)
            pg.wait_for_function("window.__reef && window.__reef.world", timeout=180000)
            pg.wait_for_timeout(3000)
            pg.locator("button", has_text=re.compile(r"PLAY|CONTINUE")).first.click()
            pg.evaluate("(n) => { const s = window.__reef; s.autopilot(true); s.start(n); setInterval(() => { s.world.immortal = true; }, 200); }", stage)
            pg.wait_for_function("window.__reef.phase === 'play'", timeout=60000)
            pg.wait_for_timeout(14000)
            print(name, pg.evaluate(FRAME, 1 if name != "card" else -1), flush=True)
            pg.wait_for_timeout(600)
            pg.evaluate(ONLY_CANVAS)
            pg.wait_for_timeout(400)
            pg.screenshot(path=os.path.join(SHOTS, f"{name}.png"))
            pg.close()
        b.close()


def _glyphs():
    src = open(os.path.join(ROOT, "src", "reef", "font.ts"), encoding="utf8").read()
    return {m.group(1): m.group(2) for m in re.finditer(r'"?(.)"?: "([01]{35})"', src)}


GLYPH = _glyphs()


def pixel_text(text, px, fill_top, fill_bottom, outline=(6, 24, 40), shadow=True):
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
    a = pixel_text("CHOMP", 10, (255, 236, 120), (255, 160, 40))
    b = pixel_text("REEF 3D", 10, (170, 255, 248), (60, 210, 230))
    k = width / b.width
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
            d.line([(0, y), (w, y)], fill=(4, 20, 34, int(255 * k)))
    out = im.convert("RGBA")
    out.alpha_composite(ov)
    return out


def build():
    os.makedirs(OUT, exist_ok=True)
    for name, (w, h, _) in SIZES.items():
        shot = Image.open(os.path.join(SHOTS, f"{name}.png")).convert("RGB").resize((w, h), Image.NEAREST)
        shot = ImageEnhance.Color(shot).enhance(1.12)
        tall = h > w
        im = shade_band(shot, 0.36 if tall else 0.44, 0.2 if tall else 0.0, 0.66)
        lg = logo(int(w * (0.76 if tall else 0.44)))
        im.alpha_composite(lg, ((w - lg.width) // 2 if tall else int(w * 0.04), int(h * (0.05 if tall else 0.07))))
        tag = pixel_text("EAT · GROW · 1000 STAGES", max(2, int(w / 300)), (255, 255, 255), (200, 240, 255))
        band = Image.new("RGBA", (w, tag.height + int(h * 0.02)), (4, 20, 34, 205))
        ImageDraw.Draw(band).line([(0, 0), (w, 0)], fill=(122, 255, 240, 255), width=max(2, w // 400))
        band.alpha_composite(tag, ((w - tag.width) // 2, int(h * 0.01)))
        im.alpha_composite(band, (0, h - band.height))
        out = im.convert("RGB")
        if name == "og":
            out.save(os.path.join(OUT, "og.jpg"), quality=88)
        else:
            out.save(os.path.join(OUT, f"{name}.webp"), quality=82)
        print("wrote", name, out.size)
    for big, small, size in (("cover", "cover-sm", (640, 360)), ("poster", "poster-sm", (640, 960))):
        Image.open(os.path.join(OUT, f"{big}.webp")).resize(size, Image.LANCZOS).save(os.path.join(OUT, f"{small}.webp"), quality=80)
        print("wrote", small, size)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps:
        capture()
    if "build" in steps:
        build()
