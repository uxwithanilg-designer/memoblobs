"""Pulsewing GP key art, made from the real game: captures a few races (headless Chrome, muted) at each art size with
only the game canvas showing — the autopilot flies until rival hover-jets are chasing just behind, then the race is
frozen and the camera set to a low three-quarter cinematic angle behind your ship as it chases the pack, their light
trails and the volcano ahead — and lays the 3D title (scripts/art/out/titles/pulsewing-gp.png from make_titles.py) and a
tag line on top: card.webp (600x800), cover.webp (1280x720), poster.webp (1000x1500), og.jpg (1200x630), and the small cover and
poster.

usage: PORT=3002 python scripts/art/pulsewing_art.py [capture] [build]
"""
import os
import re
import sys

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "pulsewing-gp")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "pulsewing")
TITLE = os.path.join(ROOT, "scripts", "art", "out", "titles", "pulsewing-gp.png")
# (width, height, stage, yaw side): all on Volcano Rim grands prix (six ships)
SIZES = {"cover": (1280, 720, 3, 1), "og": (1200, 630, 7, -1), "card": (600, 800, 5, -1), "poster": (1000, 1500, 13, -1)}

ONLY_CANVAS = """() => { document.body.style.visibility = 'hidden';
  const st = document.createElement('style'); st.textContent = 'nextjs-portal, [data-nextjs-toast] { display: none !important; }'; document.head.appendChild(st);
  const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
  if (c) c.style.visibility = 'visible'; }"""

# two or more rivals just ahead (you are chasing the pack), your ship low over the track and flying fast
READY = """() => { const s = window.__pulsewing, R = s.race, m = R.me;
  const near = R.riders.filter((r) => !r.me && !r.out && r.crash <= 0 && r.s - m.s > 7 && r.s - m.s < 40);
  return near.length >= 2 && m.h < 1.5 && m.crash <= 0 && m.v > m.top * 0.8; }"""

FRAME = """(k) => {
  const s = window.__pulsewing, R = s.race, r = s.r;
  s.pause(true);
  for (const t of r.texts) t.sp.visible = false;
  r.parts.length = 0; r.partMesh.count = 0;
  const tall = r.aspect < 1;
  // low behind and to one side of your ship, looking up the track at the pack you are chasing
  s.cam.clearShots();
  s.cam.cut({ yaw: (tall ? 0.13 : 0.3) * k, pitch: tall ? 0.16 : 0.1, dist: tall ? 7.6 : 6.8, look: tall ? 2.5 : 4, lift: tall ? 2.2 : 1.1, fov: tall ? 58 : 48, roll: -0.05 * k, upK: 0.9 });
  // your own trail would streak at the camera: keep it short
  r.ships[0].tn = Math.min(r.ships[0].tn, 6);
  return { n: s.def.n, s: R.me.s | 0, place: R.place };
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    port = os.environ.get("PORT", "3002")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--enable-gpu-rasterization", "--use-angle=d3d11"])
        for name, (w, h, stage, side) in SIZES.items():
            if os.environ.get("ONLY") and name not in os.environ["ONLY"].split(","):
                continue
            pg = b.new_page(viewport={"width": w // 2, "height": h // 2}, device_scale_factor=2)
            pg.goto(f"http://localhost:{port}/play?g=pulsewing-gp", wait_until="domcontentloaded", timeout=180000)
            pg.wait_for_function("window.__pulsewing && window.__pulsewing.race", timeout=180000)
            pg.wait_for_timeout(3000)
            pg.locator("button", has_text=re.compile(r"RACE|CONTINUE")).first.click()
            pg.evaluate("(n) => { const s = window.__pulsewing; s.autopilot(true); s.start(n); }", stage)
            pg.wait_for_function("window.__pulsewing.phase === 'play'", timeout=180000)
            pg.wait_for_timeout(5000)
            for _ in range(300):
                if pg.evaluate(READY):
                    break
                pg.wait_for_timeout(100)
            print(name, pg.evaluate(FRAME, side), flush=True)
            pg.wait_for_timeout(700)
            pg.evaluate(ONLY_CANVAS)
            pg.wait_for_timeout(400)
            pg.screenshot(path=os.path.join(SHOTS, f"{name}.png"))
            pg.close()
        b.close()


TAG_FONT = os.path.join(ROOT, "scripts", "art", "fonts", "Audiowide-Regular.ttf")


def logo(width):
    t = Image.open(TITLE).convert("RGBA")
    k = width / t.width
    return t.resize((int(t.width * k), int(t.height * k)), Image.LANCZOS)


def tagline(w):
    size = max(14, int(w / 44))
    f = ImageFont.truetype(TAG_FONT, size)
    text = "ROLL  /  BOOST  /  RIDE THE WALLS  /  1000+ STAGES"
    band = Image.new("RGBA", (w, int(size * 2.1)), (10, 6, 4, 220))
    d = ImageDraw.Draw(band)
    d.line([(0, 0), (w, 0)], fill=(255, 138, 26, 255), width=max(2, w // 400))
    d.text((w // 2, band.height // 2 + 1), text, font=f, fill=(255, 244, 228), anchor="mm")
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
            d.line([(0, y), (w, y)], fill=(10, 4, 2, int(255 * k)))
    out = im.convert("RGBA")
    out.alpha_composite(ov)
    return out


def build():
    os.makedirs(OUT, exist_ok=True)
    for name, (w, h, _, _) in SIZES.items():
        shot = Image.open(os.path.join(SHOTS, f"{name}.png")).convert("RGB").resize((w, h), Image.LANCZOS)
        shot = ImageEnhance.Contrast(ImageEnhance.Color(shot).enhance(1.1)).enhance(1.05)
        tall = h > w
        im = shade_band(shot, 0.34 if tall else 0.4, 0.14 if tall else 0.0, 0.62)
        lg = logo(int(w * (0.9 if tall else 0.46)))
        im.alpha_composite(lg, ((w - lg.width) // 2 if tall else int(w * 0.015), int(h * (0.035 if tall else 0.03))))
        band = tagline(w)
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
