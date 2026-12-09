"""Orbit Up key art, made from the real game: captures a few galaxies (headless Chrome, muted) at each art size with
only the game canvas showing — the autopilot rolls the planet down the road for a while, until green-tag and red-tag
planets are just ahead, then the camera is set to a low three-quarter cinematic angle behind it — and lays a chunky
glossy title (Lilita One, gradient fill, thick outline and an extruded drop) and a tag line on top: card.webp
(600x800), cover.webp (1280x720), poster.webp (1000x1500), og.jpg (1200x630), and the small cover and poster.

usage: PORT=3000 python scripts/art/orbit_art.py [capture] [build]
"""
import os
import re
import sys

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "orbit-up")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "orbit")
# (width, height, stage, sector): Aurora Drift, Twin Suns, the Candy Nebula and the Crystal Cluster
SIZES = {"cover": (1280, 720, 160, 6), "og": (1200, 630, 660, 6), "card": (600, 800, 24, 4), "poster": (1000, 1500, 310, 6)}

ONLY_CANVAS = """() => { document.body.style.visibility = 'hidden';
  const st = document.createElement('style'); st.textContent = 'nextjs-portal, [data-nextjs-toast] { display: none !important; }'; document.head.appendChild(st);
  const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
  if (c) c.style.visibility = 'visible'; }"""

# planets with tags just ahead of the ball, on both sides if possible
READY = """() => { const s = window.__orbit, w = s.world;
  const near = w.L.objs.filter((o) => o.k === 'rival' && o.alive && o.s - w.s > 7 && o.s - w.s < 26);
  return near.length >= 2 && near.some((o) => o.L > w.level) && near.some((o) => o.L <= w.level) && !w.falling && w.h < 0.2; }"""

FRAME = """(k) => {
  const s = window.__orbit, w = s.world;
  s.pause(true);
  for (const t of s.r.texts) { t.on = false; t.s.visible = false; }
  for (const q of s.r.parts) q.on = false;
  s.r.partMesh.count = 0;
  const a = s.aim();
  const tall = s.r.aspect < 1;
  // a low three-quarter angle behind the planet, the road and its planets ahead
  s.cam.clearShots();
  s.cam.cut({ yaw: 0.32 * k, pitch: tall ? 0.3 : 0.2, dist: a.dist * (tall ? 0.8 : 0.66), look: 14, lift: w.r * 0.9, fov: tall ? 62 : 52 });
  return { n: s.def.n, level: w.level, s: w.s | 0 };
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    port = os.environ.get("PORT", "3000")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--enable-gpu-rasterization", "--use-angle=d3d11"])
        for name, (w, h, stage, sector) in SIZES.items():
            pg = b.new_page(viewport={"width": w // 2, "height": h // 2}, device_scale_factor=2)
            pg.goto(f"http://localhost:{port}/play?g=orbit-up", wait_until="domcontentloaded", timeout=180000)
            pg.wait_for_function("window.__orbit && window.__orbit.world", timeout=180000)
            pg.wait_for_timeout(3000)
            pg.locator("button", has_text=re.compile(r"PLAY|CONTINUE")).first.click()
            pg.evaluate("([n, sec]) => { const s = window.__orbit; s.autopilot(true); s.start(n, { stage: n, sector: sec, level: 0, gulps: 0, dust: 0, comets: 0, bumps: 0 }); }", [stage, sector])
            pg.wait_for_function("window.__orbit.phase === 'play'", timeout=180000)
            pg.wait_for_timeout(2500)
            for _ in range(120):
                if pg.evaluate(READY):
                    break
                pg.wait_for_timeout(100)
            print(name, pg.evaluate(FRAME, 1 if name != "card" else -1), flush=True)
            pg.wait_for_timeout(500)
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
    a = chunky("ORBIT", 220, (200, 240, 255), (60, 150, 255), (16, 40, 120), 16)
    b = chunky("UP!", 220, (255, 238, 120), (255, 150, 30), (110, 36, 8), 16)
    c = chunky("LEVEL UP BALL 3D", 90, (255, 255, 255), (220, 210, 255), (40, 24, 90), 9)
    k = width / a.width
    a = a.resize((int(a.width * k), int(a.height * k)), Image.LANCZOS)
    b = b.resize((int(b.width * k), int(b.height * k)), Image.LANCZOS)
    kc = (width * 0.92) / c.width
    c = c.resize((int(c.width * kc), int(c.height * kc)), Image.LANCZOS)
    gap = int(40 * k)
    im = Image.new("RGBA", (max(a.width, b.width, c.width), a.height + b.height + c.height - gap * 2), (0, 0, 0, 0))
    im.alpha_composite(a, ((im.width - a.width) // 2, 0))
    im.alpha_composite(b, ((im.width - b.width) // 2, a.height - gap))
    im.alpha_composite(c, ((im.width - c.width) // 2, a.height + b.height - gap * 2))
    sh = Image.new("RGBA", (im.width + 80, im.height + 80), (0, 0, 0, 0))
    sh.paste(Image.new("RGBA", im.size, (10, 6, 30, 150)), (40, 52), im.split()[3])
    sh = sh.filter(ImageFilter.GaussianBlur(16))
    sh.alpha_composite(im, (40, 40))
    return sh


def tagline(w, h):
    size = max(16, int(w / 36))
    f = ImageFont.truetype(FONT, size)
    text = "ROLL  ·  SWALLOW  ·  GROW  ·  1000+ STAGES"
    band = Image.new("RGBA", (w, int(size * 1.9)), (24, 18, 64, 215))
    d = ImageDraw.Draw(band)
    d.line([(0, 0), (w, 0)], fill=(122, 216, 255, 255), width=max(2, w // 400))
    d.text((w // 2, band.height // 2 + 1), text, font=f, fill=(255, 255, 255), anchor="mm", stroke_width=max(1, size // 12), stroke_fill=(24, 18, 64))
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
            d.line([(0, y), (w, y)], fill=(24, 18, 64, int(255 * k)))
    out = im.convert("RGBA")
    out.alpha_composite(ov)
    return out


def build():
    os.makedirs(OUT, exist_ok=True)
    for name, (w, h, _, _) in SIZES.items():
        shot = Image.open(os.path.join(SHOTS, f"{name}.png")).convert("RGB").resize((w, h), Image.LANCZOS)
        shot = ImageEnhance.Color(shot).enhance(1.08)
        tall = h > w
        im = shade_band(shot, 0.36 if tall else 0.42, 0.16 if tall else 0.0, 0.5)
        lg = logo(int(w * (0.66 if tall else 0.36)))
        im.alpha_composite(lg, ((w - lg.width) // 2 if tall else int(w * 0.02), int(h * (0.02 if tall else 0.03))))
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
