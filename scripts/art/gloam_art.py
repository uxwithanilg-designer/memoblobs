"""Gloamwick Manor key art, made from the real game: loads a floor of the house in headless Chrome (muted) at each art
size with only the game canvas showing, finds the longest straight view down a hall, stands you at one end and the Gloam at the
other, facing you, then freezes the night and looks through your eyes, your lantern on it — and lays the 3D title (scripts/art/out/titles/gloamwick-manor.png from make_titles.py) and a tag line on
top: card.webp (600x800), cover.webp (1280x720), poster.webp (1000x1500), og.jpg (1200x630), and the small cover and
poster.

usage: PORT=3002 python scripts/art/gloam_art.py [capture] [build]      (TRY=1,61,201 SIZE=cover to try stages)
"""
import os
import re
import sys

from PIL import Image, ImageDraw, ImageEnhance, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "gloamwick-manor")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "gloam")
TITLE = os.path.join(ROOT, "scripts", "art", "out", "titles", "gloamwick-manor.png")
# (width, height, stage, side)
SIZES = {"cover": (1280, 720, 201, 1), "og": (1200, 630, 201, 1), "card": (600, 800, 1, -1), "poster": (1000, 1500, 1011, 1)}

ONLY_CANVAS = """() => { document.body.style.visibility = 'hidden';
  const st = document.createElement('style'); st.textContent = 'nextjs-portal, [data-nextjs-toast] { display: none !important; }'; document.head.appendChild(st);
  const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
  if (c) c.style.visibility = 'visible'; }"""

# the longest straight lit view along a hall: you at one end, the Gloam at the other
STAGE = """([n, side]) => {
  const g = window.__gloam;
  g.load(n, true);
  const s = g.s, h = s.h, p = s.p;
  s.auto = false; s.mx = 0; s.my = 0;
  const D = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  let best = null;
  for (let y = 1; y < h.H - 1; y++) for (let x = 1; x < h.W - 1; x++) {
    if (s.sightSolid(x, y) || h.t[y * h.W + x] !== 1) continue;
    for (let d = 0; d < 4; d++) {
      let k = 1;
      while (k < 10 && !s.sightSolid(x + D[d][0] * k, y + D[d][1] * k)) k++;
      // room to the sides at your end (the camera stands there) and light along the way
      const sx = -D[d][1], sy = D[d][0];
      const wide = (s.sightSolid(x + sx, y + sy) ? 0 : 1) + (s.sightSolid(x - sx, y - sy) ? 0 : 1);
      const back = s.sightSolid(x - D[d][0], y - D[d][1]) ? 0 : 1;
      let lit = 0; for (let j = 0; j < k; j++) lit += s.litAt(x + D[d][0] * j + 0.5, y + D[d][1] * j + 0.5) ? 1 : 0;
      const score = Math.min(k, 8) * 2 + wide + back * 2 + lit * 0.6;
      if (!best || score > best.score) best = { x, y, d, k, score };
    }
  }
  const [dx, dy] = D[best.d];
  const yaw = Math.atan2(-dx, -dy);
  const c = s.cs.find((q) => q.kind === 'gloam') ?? s.cs[0];
  const far = Math.min(best.k - 0.7, 3.3);
  const pos = { px: best.x + 0.5, py: best.y + 0.5, cx: best.x + 0.5 + dx * far, cy: best.y + 0.5 + dy * far, yaw };
  window.__gmArt = { pos, c: c.i };
  const hold = () => { const a = window.__gmArt, q = s.cs[a.c];
    p.x = a.pos.px; p.y = a.pos.py; p.yaw = a.pos.yaw; p.pitch = 0.05; p.light = true; p.battery = 1;
    q.x = a.pos.cx; q.y = a.pos.cy; q.yaw = a.pos.yaw + Math.PI; q.state = 'hunt'; q.v = 0; q.sees = true; q.alert = 0.6;
    for (const o of s.cs) if (o !== q) { o.x = -50; o.y = -50; } };
  window.__gmHold = setInterval(hold, 10); hold();
  return { n: g.def.n, type: g.def.type, w: g.def.w, kind: c.kind, run: best.k, score: +best.score.toFixed(1) };
}"""

FRAME = """(side) => {
  const g = window.__gloam, r = g.r, a = window.__gmArt, V = r.camera.position.constructor;
  const tall = r.aspect < 1;
  const fx = -Math.sin(a.pos.yaw), fz = -Math.cos(a.pos.yaw), rx = -fz, rz = fx;
  // through your eyes, the lantern on the thing at the end of the hall
  const pos = new V(a.pos.px - fx * 0.3 + rx * 0.12 * side, 1.6, a.pos.py - fz * 0.3 + rz * 0.12 * side);
  const look = new V(a.pos.cx - rx * 0.1 * side, tall ? 1.35 : 1.5, a.pos.cy - rz * 0.1 * side);
  const shot = { pos, look, fov: tall ? 68 : 54, roll: -0.025 * side };
  g.cam.clearShots(); g.cam.cut(shot); g.cam.shot(shot, 0.01, 999);
  return { tall };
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
            pg.goto(f"http://localhost:{port}/play?g=gloamwick-manor&autoplay=1", wait_until="domcontentloaded", timeout=300000)
            pg.wait_for_function("window.__gloam && window.__gloam.s", timeout=300000)
            pg.wait_for_timeout(2500)
            print(name, pg.evaluate(STAGE, [stage, side]), flush=True)
            pg.wait_for_timeout(1500)
            print("  frame", pg.evaluate(FRAME, side), flush=True)
            pg.wait_for_timeout(1400)
            pg.evaluate("() => window.__gloam.pause(true)")
            pg.wait_for_timeout(300)
            pg.evaluate(ONLY_CANVAS)
            pg.wait_for_timeout(400)
            pg.screenshot(path=os.path.join(SHOTS, f"{name}.png"))
            pg.close()
        b.close()


TAG_FONT = os.path.join(ROOT, "scripts", "art", "fonts", "AlfaSlabOne-Regular.ttf")


def logo(width):
    t = Image.open(TITLE).convert("RGBA")
    k = width / t.width
    return t.resize((int(t.width * k), int(t.height * k)), Image.LANCZOS)


def tagline(w, tall=False):
    size = max(14, int(w / (24 if tall else 42)))
    f = ImageFont.truetype(TAG_FONT, size)
    text = "HIDE  /  SEEK  /  1000+ STAGES" if tall else "HIDE  /  SEEK  /  ESCAPE  /  1000+ STAGES"
    band = Image.new("RGBA", (w, int(size * 2.1)), (14, 4, 6, 230))
    d = ImageDraw.Draw(band)
    d.line([(0, 0), (w, 0)], fill=(255, 120, 60, 255), width=max(2, w // 400))
    d.text((w // 2, band.height // 2 + 1), text, font=f, fill=(255, 236, 214), anchor="mm")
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
            d.line([(0, y), (w, y)], fill=(6, 2, 4, int(255 * k)))
    out = im.convert("RGBA")
    out.alpha_composite(ov)
    return out


def build():
    os.makedirs(OUT, exist_ok=True)
    for name, (w, h, _, _) in SIZES.items():
        shot = Image.open(os.path.join(SHOTS, f"{name}.png")).convert("RGB").resize((w, h), Image.LANCZOS)
        shot = ImageEnhance.Brightness(ImageEnhance.Contrast(shot).enhance(1.06)).enhance(1.12)
        tall = h > w
        im = shade_band(shot, 0.34 if tall else 0.42, 0.14 if tall else 0.0, 0.6)
        lg = logo(int(w * (0.84 if tall else 0.44)))
        im.alpha_composite(lg, ((w - lg.width) // 2 if tall else int(w * 0.025), int(h * 0.035)))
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
