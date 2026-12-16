"""Blockbound key art, made from the real game: loads a stage in headless Chrome (muted) at each art size with only
the game canvas showing, lets Kubo play it by itself until it is high in the air over a gap, freezes that moment and
frames it from the side and a little in front (Kubo's face, the course running on behind it, the sky islands around) —
then lays the 3D title (scripts/art/out/titles/blockbound.png from make_titles.py) and a tag line on top:
card.webp (600x800), cover.webp (1280x720), poster.webp (1000x1500), og.jpg (1200x630), and the small cover and poster.

usage: PORT=3006 python scripts/art/bound_art.py [capture] [build]      (TRY=31,61,551 SIZE=cover to try stages)
"""
import os
import sys

from PIL import Image, ImageDraw, ImageEnhance, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "blockbound")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "bound")
TITLE = os.path.join(ROOT, "scripts", "art", "out", "titles", "blockbound.png")
# (width, height, stage, side)
SIZES = {"cover": (1280, 720, 130, -1), "og": (1200, 630, 130, -1), "card": (600, 800, 33, 1), "poster": (1000, 1500, 262, 1)}

ONLY_CANVAS = """() => { document.body.style.visibility = 'hidden';
  const st = document.createElement('style'); st.textContent = 'nextjs-portal, [data-nextjs-toast] { display: none !important; }'; document.head.appendChild(st);
  const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
  if (c) c.style.visibility = 'visible'; }"""

# Kubo plays the stage by itself; wait for a jump near its top, over open air, a few platforms in
STAGE = """(n) => { const g = window.__blockbound; g.load(n, true); g.s.immortal = true; return { n: g.def.n, type: g.def.type, w: g.def.w }; }"""
AIR = """() => { const s = window.__blockbound.s, p = s.p;
  if (s.t < 4 || p.ground >= 0 || p.vy > 2.2 || p.vy < 0.4 || s.dead > 0) return false;
  return s.platUnder(p.x, p.z, p.y + 0.05, 1.6) < 0; }"""

FRAME = """(side) => {
  const g = window.__blockbound, r = g.r, s = g.s, p = s.p, V = r.camera.position.constructor;
  g.pause(true);
  const tall = r.aspect < 1;
  const sp = Math.hypot(p.vx, p.vz) || 1, fx = p.vx / sp, fz = p.vz / sp, rx = -fz * side, rz = fx * side;
  // from the side and a little ahead: Kubo's face, the course running on behind it
  const back = tall ? 4.6 : 3.9;
  const pos = new V(p.x + rx * back + fx * 1.9, p.y + (tall ? 1.6 : 1.0), p.z + rz * back + fz * 1.9);
  // wide frames: the look runs ahead of Kubo, so it sits off to one side and leaps into the open frame
  const ahead = tall ? 0.9 : 1.9;
  const look = new V(p.x + fx * ahead - rx * 0.6, p.y + (tall ? 1.2 : 0.35), p.z + fz * ahead - rz * 0.6);
  // nobody stands in front of Kubo: rivals close to it, or between it and the camera, step out of the shot
  for (const q of s.racers) {
    const b = q.b, ax = pos.x - p.x, az = pos.z - p.z, L2 = ax * ax + az * az;
    const t = Math.max(0, Math.min(1, ((b.x - p.x) * ax + (b.z - p.z) * az) / L2));
    if (Math.hypot(b.x - p.x, b.z - p.z) < 2.8 || Math.hypot(b.x - p.x - ax * t, b.z - p.z - az * t) < 1.3) { b.x = -999; b.z = -999; b.y = -99; }
  }
  const shot = { pos, look, fov: tall ? 64 : 50, roll: 0.03 * side };
  g.cam.clearShots(); g.cam.cut(shot); g.cam.shot(shot, 0.01, 999);
  window.__bdArt = shot;
  return { tall, y: +p.y.toFixed(2), vy: +p.vy.toFixed(2) };
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    port = os.environ.get("PORT", "3006")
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
            pg.goto(f"http://localhost:{port}/play?g=blockbound&autoplay=1", wait_until="load", timeout=300000)
            pg.wait_for_function("window.__blockbound && window.__blockbound.s", timeout=300000)
            pg.wait_for_timeout(2000)
            print(name, pg.evaluate(STAGE, stage), flush=True)
            try:
                pg.wait_for_function(AIR, timeout=60000, polling="raf")
            except Exception:
                print("  no clean jump found, taking what is there", flush=True)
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
    text = "RUN  ·  JUMP  ·  1000+ STAGES" if tall else "RUN  ·  JUMP  ·  CLIMB  ·  20 SKY WORLDS  ·  1000+ STAGES"
    band = Image.new("RGBA", (w, int(size * 2.0)), (20, 32, 90, 225))
    d = ImageDraw.Draw(band)
    d.line([(0, 0), (w, 0)], fill=(255, 210, 58, 255), width=max(3, w // 320))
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
            d.line([(0, y), (w, y)], fill=(18, 40, 120, int(255 * k)))
    out = im.convert("RGBA")
    out.alpha_composite(ov)
    return out


def build():
    os.makedirs(OUT, exist_ok=True)
    for name, (w, h, _, _) in SIZES.items():
        shot = Image.open(os.path.join(SHOTS, f"{name}.png")).convert("RGB").resize((w, h), Image.LANCZOS)
        shot = ImageEnhance.Color(ImageEnhance.Contrast(shot).enhance(1.05)).enhance(1.08)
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
