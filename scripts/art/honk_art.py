"""Honk Out 3D key art, made from the real game: captures a few districts (headless Chrome, muted) at each art size with
only the game canvas showing — the autopilot taps cars out of the lot for a while so the bays fill and passengers walk
up, then the camera is set to a low three-quarter cinematic angle over the lot — and lays a chunky glossy title (Lilita
One, gradient fill, thick outline and an extruded drop) and a tag line on top: card.webp (600x800), cover.webp
(1280x720), poster.webp (1000x1500), og.jpg (1200x630), and the small cover and poster.

usage: PORT=3000 python scripts/art/honk_art.py [capture] [build]
"""
import os
import re
import sys

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "honk-out")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "honk")
# Beach Boulevard, Downtown, the Snowy Village and Blossom Town
SIZES = {"cover": (1280, 720, 110), "og": (1200, 630, 61), "card": (600, 800, 155), "poster": (1000, 1500, 263)}

ONLY_CANVAS = """() => { document.body.style.visibility = 'hidden';
  const st = document.createElement('style'); st.textContent = 'nextjs-portal, [data-nextjs-toast] { display: none !important; }'; document.head.appendChild(st);
  const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
  if (c) c.style.visibility = 'visible'; }"""

FRAME = """(k) => {
  const s = window.__honk, w = s.world;
  s.pause(true);
  for (const t of s.r.texts) { t.on = false; t.s.visible = false; }
  const v = s.view(w.lotI);
  const tall = s.r.aspect < 1;
  // a low three-quarter angle over the lot, the bays and the queue up front
  s.cam.cut({ tx: v.tx + (tall ? 0 : 1.5), tz: v.tz + (tall ? 0.5 : -0.5), dist: v.dist * (tall ? 0.86 : 0.8), yaw: 0.42 * k, pitch: tall ? 0.78 : 0.66 });
  return { lot: w.lotI, cars: w.lot.cars.filter((c) => c.state !== 'gone').length, queue: w.lot.queue.length };
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    port = os.environ.get("PORT", "3000")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--enable-gpu-rasterization", "--use-angle=d3d11"])
        for name, (w, h, stage) in SIZES.items():
            pg = b.new_page(viewport={"width": w // 2, "height": h // 2}, device_scale_factor=2)
            pg.goto(f"http://localhost:{port}/play?g=honk-out", wait_until="domcontentloaded", timeout=180000)
            pg.wait_for_function("window.__honk && window.__honk.world", timeout=180000)
            pg.wait_for_timeout(3000)
            pg.locator("button", has_text=re.compile(r"PLAY|CONTINUE")).first.click()
            pg.evaluate("(n) => { const s = window.__honk; s.autopilot(true); s.start(n); }", stage)
            pg.wait_for_function("window.__honk.phase === 'play'", timeout=180000)
            pg.wait_for_timeout(3200)
            print(name, pg.evaluate(FRAME, 1 if name != "card" else -1), flush=True)
            pg.wait_for_timeout(600)
            pg.evaluate(ONLY_CANVAS)
            pg.wait_for_timeout(400)
            pg.screenshot(path=os.path.join(SHOTS, f"{name}.png"))
            pg.close()
        b.close()


FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")


def chunky(text, size, top, bottom, edge, stroke):
    """one word: a vertical gradient fill, a thick outline, an extruded drop and a soft shine on the upper half"""
    f = ImageFont.truetype(FONT, size)
    l, t, r, b = ImageDraw.Draw(Image.new("L", (1, 1))).textbbox((0, 0), text, font=f, stroke_width=stroke)
    depth = max(3, int(size * 0.08))
    w, h = r - l + 16, b - t + depth + 16
    ox, oy = -l + 8, -t + 8
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for k in range(depth, 0, -1):
        d.text((ox, oy + k), text, font=f, fill=edge, stroke_width=stroke, stroke_fill=edge)
    d.text((ox, oy), text, font=f, fill=edge, stroke_width=stroke, stroke_fill=edge)
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).text((ox, oy), text, font=f, fill=255)
    x0, y0, x1, y1 = mask.getbbox()
    grad = Image.new("RGBA", (w, h))
    gd = ImageDraw.Draw(grad)
    for y in range(h):
        k = min(1.0, max(0.0, (y - y0) / max(1, y1 - y0)))
        gd.line([(0, y), (w, y)], fill=tuple(int(top[i] + (bottom[i] - top[i]) * k) for i in range(3)) + (255,))
    im.paste(grad, (0, 0), mask)
    shine = Image.new("RGBA", (w, h), (255, 255, 255, 0))
    sd = ImageDraw.Draw(shine)
    for y in range(y0, y0 + int((y1 - y0) * 0.42)):
        sd.line([(0, y), (w, y)], fill=(255, 255, 255, int(70 * (1 - (y - y0) / max(1, (y1 - y0) * 0.42)))))
    im.paste(Image.alpha_composite(im, shine), (0, 0), mask)
    return im


def logo(width):
    a = chunky("HONK", 220, (255, 238, 120), (255, 150, 30), (110, 36, 8), 16)
    b = chunky("OUT 3D", 220, (200, 255, 232), (40, 200, 150), (10, 78, 68), 16)
    k = width / b.width
    a = a.resize((int(a.width * k), int(a.height * k)), Image.LANCZOS)
    b = b.resize((int(b.width * k), int(b.height * k)), Image.LANCZOS)
    im = Image.new("RGBA", (max(a.width, b.width), a.height + b.height - int(40 * k)), (0, 0, 0, 0))
    im.alpha_composite(a, ((im.width - a.width) // 2, 0))
    im.alpha_composite(b, ((im.width - b.width) // 2, a.height - int(40 * k)))
    sh = Image.new("RGBA", (im.width + 80, im.height + 80), (0, 0, 0, 0))
    sh.paste(Image.new("RGBA", im.size, (10, 6, 30, 150)), (40, 52), im.split()[3])
    sh = sh.filter(ImageFilter.GaussianBlur(16))
    sh.alpha_composite(im, (40, 40))
    return sh


def tagline(w, h):
    size = max(16, int(w / 36))
    f = ImageFont.truetype(FONT, size)
    text = "TAP  ·  PARK  ·  1000 STAGES"
    band = Image.new("RGBA", (w, int(size * 1.9)), (24, 20, 60, 215))
    d = ImageDraw.Draw(band)
    d.line([(0, 0), (w, 0)], fill=(255, 210, 63, 255), width=max(2, w // 400))
    d.text((w // 2, band.height // 2 + 1), text, font=f, fill=(255, 255, 255), anchor="mm", stroke_width=max(1, size // 12), stroke_fill=(24, 20, 60))
    return band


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
            d.line([(0, y), (w, y)], fill=(24, 20, 60, int(255 * k)))
    out = im.convert("RGBA")
    out.alpha_composite(ov)
    return out


def build():
    os.makedirs(OUT, exist_ok=True)
    for name, (w, h, _) in SIZES.items():
        shot = Image.open(os.path.join(SHOTS, f"{name}.png")).convert("RGB").resize((w, h), Image.LANCZOS)
        shot = ImageEnhance.Color(shot).enhance(1.08)
        tall = h > w
        im = shade_band(shot, 0.34 if tall else 0.4, 0.16 if tall else 0.0, 0.5)
        lg = logo(int(w * (0.72 if tall else 0.4)))
        im.alpha_composite(lg, ((w - lg.width) // 2 if tall else int(w * 0.02), int(h * (0.03 if tall else 0.04))))
        band = tagline(w, h)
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
