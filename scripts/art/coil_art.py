"""Coilfeast key art, made from the real game: loads a stage in headless Chrome (muted) at each art size with only the
game canvas showing, lets your snake play it by itself for a while so it grows long among the rivals, freezes that
moment and frames it low and in front of its face (the glossy body curling away behind it, food and rivals round it,
the giant table props beyond) — then lays the 3D title (scripts/art/out/titles/coilfeast.png from make_titles.py) and
a tag line on top: card.webp (600x800), cover.webp (1280x720), poster.webp (1000x1500), og.jpg (1200x630), and the
small cover and poster.

usage: PORT=3002 python scripts/art/coil_art.py [capture] [build]      (TRY=3,53,205 SIZE=cover to try stages)
"""
import os
import sys

from PIL import Image, ImageDraw, ImageEnhance, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "coilfeast")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "coil")
TITLE = os.path.join(ROOT, "scripts", "art", "out", "titles", "coilfeast.png")
# (width, height, stage, side)
SIZES = {"cover": (1280, 720, 555, 1), "og": (1200, 630, 555, 1), "card": (600, 800, 355, -1), "poster": (1000, 1500, 163, -1)}

ONLY_CANVAS = """() => { document.body.style.visibility = 'hidden';
  const st = document.createElement('style'); st.textContent = 'nextjs-portal, [data-nextjs-toast] { display: none !important; }'; document.head.appendChild(st);
  const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
  if (c) c.style.visibility = 'visible'; }"""

# your snake plays the stage by itself, can't be hurt, and starts long so it curls nicely
STAGE = """(n) => { const g = window.__coil; g.start(n); g.autopilot(true); g.world.immortal = true; g.world.player.len = 85;
  return { n: g.def.n, kind: g.def.kind, world: g.def.world }; }"""
READY = """() => { const g = window.__coil; return g.phase === 'play' && g.world.t > 9 && g.world.player.alive; }"""

FRAME = """(side) => {
  const g = window.__coil, w = g.world, P = w.player, r = g.r;
  g.pause(true);
  const tall = r.aspect < 1;
  // low, in front of the head and a little to one side: the face, the body curling away behind
  const a = P.ang + side * 0.45;
  // wide frames: the look shifts sideways so the snake sits right of the title
  const sh = tall ? 0 : Number(window.__coilShift ?? 120), lx = -Math.sin(a) * sh, ly = Math.cos(a) * sh;
  const pose = { x: P.x + Math.cos(a) * (tall ? 50 : 70) + lx, y: P.y + Math.sin(a) * (tall ? 50 : 70) + ly, dist: tall ? 290 : 250, pitch: tall ? 0.8 : 0.72, yaw: Math.PI / 2 - a };
  P.invuln = 0; P.ghost = 0;
  for (const t of r.texts) t.sp.visible = false;
  g.cam.clearShots(); g.cam.cut(pose);
  // nobody's body runs between the camera and your snake's face
  return { tall, len: P.len, ang: +P.ang.toFixed(2), rivals: w.snakes.filter((s) => s.alive && !s.player).length };
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    port = os.environ.get("PORT", "3002")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--enable-gpu-rasterization", "--use-angle=d3d11"])
        jobs = list(SIZES.items())
        if os.environ.get("TRY"):
            w0, h0, _, sd = SIZES[os.environ.get("SIZE", "cover")]
            jobs = [(f"try_{os.environ.get('SIZE', 'cover')}_{n}", (w0, h0, int(n), sd)) for n in os.environ["TRY"].split(",")]
        for name, (w, h, stage, side) in jobs:
            if os.environ.get("ONLY") and name not in os.environ["ONLY"].split(","):
                continue
            pg = b.new_page(viewport={"width": w // 2, "height": h // 2}, device_scale_factor=2)
            pg.goto(f"http://localhost:{port}/play?g=coilfeast&autoplay=1", wait_until="load", timeout=300000)
            pg.wait_for_function("window.__coil && window.__coil.world", timeout=300000)
            pg.wait_for_timeout(2000)
            print(name, pg.evaluate(STAGE, stage), flush=True)
            try:
                pg.wait_for_function(READY, timeout=90000, polling=500)
            except Exception:
                print("  not ready, taking what is there", flush=True)
            print("  frame", pg.evaluate(FRAME, side), flush=True)
            pg.wait_for_timeout(900)
            pg.evaluate(ONLY_CANVAS)
            pg.wait_for_timeout(400)
            pg.screenshot(path=os.path.join(SHOTS, f"{name}.png"))
            pg.close()
        b.close()


TAG_FONT = os.path.join(ROOT, "scripts", "art", "fonts", "Fredoka-Bold.ttf")


def logo(width):
    t = Image.open(TITLE).convert("RGBA")
    k = width / t.width
    return t.resize((int(t.width * k), int(t.height * k)), Image.LANCZOS)


def tagline(w, tall=False):
    size = max(13, int(w / (24 if tall else 44)))
    f = ImageFont.truetype(TAG_FONT, size)
    text = "EAT  ·  GROW  ·  1000+ STAGES" if tall else "EAT  ·  GROW  ·  COIL  ·  20 FOOD WORLDS  ·  1000+ STAGES"
    band = Image.new("RGBA", (w, int(size * 2.0)), (74, 10, 42, 225))
    d = ImageDraw.Draw(band)
    d.line([(0, 0), (w, 0)], fill=(255, 216, 74, 255), width=max(3, w // 320))
    d.text((w // 2, band.height // 2 + 1), text, font=f, fill=(255, 255, 255), anchor="mm")
    return band


def shade_band(im, top, bottom, strength=0.5):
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
            d.line([(0, y), (w, y)], fill=(60, 10, 40, int(255 * k)))
    out = im.convert("RGBA")
    out.alpha_composite(ov)
    return out


def build():
    os.makedirs(OUT, exist_ok=True)
    for name, (w, h, _, _) in SIZES.items():
        shot = Image.open(os.path.join(SHOTS, f"{name}.png")).convert("RGB").resize((w, h), Image.LANCZOS)
        shot = ImageEnhance.Color(ImageEnhance.Contrast(shot).enhance(1.05)).enhance(1.06)
        tall = h > w
        im = shade_band(shot, 0.3 if tall else 0.36, 0.12 if tall else 0.0, 0.45)
        lg = logo(int(w * (0.9 if tall else 0.5)))
        im.alpha_composite(lg, ((w - lg.width) // 2 if tall else int(w * 0.02), int(h * 0.03)))
        band = tagline(w, tall)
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
