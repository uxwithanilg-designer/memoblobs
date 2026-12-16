"""Hollowmere Grand key art, made from the real game: loads a floor of the hotel in headless Chrome (muted) at each art
size with only the game canvas showing, finds a long straight hall, stands the Concierge at the far end and Ivy walking towards the camera in
front of it, then freezes the night and films her from low in front, the thing behind her — and lays
the 3D title (scripts/art/out/titles/hollowmere-grand.png from make_titles.py) and a tag line on top: card.webp (600x800),
cover.webp (1280x720), poster.webp (1000x1500), og.jpg (1200x630), and the small cover and poster.

usage: PORT=3002 python scripts/art/hollow_art.py [capture] [build]      (TRY=1,61,201 SIZE=cover to try floors)
"""
import os
import re
import sys

from PIL import Image, ImageDraw, ImageEnhance, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "hollowmere-grand")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "hollow")
TITLE = os.path.join(ROOT, "scripts", "art", "out", "titles", "hollowmere-grand.png")
# (width, height, stage, side)
SIZES = {"cover": (1280, 720, 61, 1), "og": (1200, 630, 61, 1), "card": (600, 800, 1, -1), "poster": (1000, 1500, 361, 1)}

ONLY_CANVAS = """() => { document.body.style.visibility = 'hidden';
  const st = document.createElement('style'); st.textContent = 'nextjs-portal, [data-nextjs-toast] { display: none !important; }'; document.head.appendChild(st);
  const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
  if (c) c.style.visibility = 'visible'; }"""

# a long straight lit hall: the Concierge at the far end, Ivy walking towards the camera in front of it
STAGE = """([n, side]) => {
  const g = window.__hollow;
  g.load(n, true);
  const s = g.s, h = s.h, p = s.p;
  s.auto = false; s.mx = 0; s.my = 0;
  const D = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  let best = null;
  for (let y = 1; y < h.H - 1; y++) for (let x = 1; x < h.W - 1; x++) {
    if (s.sightSolid(x, y) || h.t[y * h.W + x] !== 1) continue;
    for (let d = 0; d < 4; d++) {
      let k = 1;
      while (k < 11 && !s.sightSolid(x + D[d][0] * k, y + D[d][1] * k)) k++;
      const sx = -D[d][1], sy = D[d][0];
      let wide = 0; for (let j = 2; j < Math.min(k, 7); j++) wide += (s.sightSolid(x + D[d][0] * j + sx, y + D[d][1] * j + sy) ? 0 : 0.5) + (s.sightSolid(x + D[d][0] * j - sx, y + D[d][1] * j - sy) ? 0 : 0.5);
      let lit = 0; for (let j = 0; j < k; j++) lit += s.litAt(x + D[d][0] * j + 0.5, y + D[d][1] * j + 0.5) ? 1 : 0;
      const score = Math.min(k, 8) * 3 + Math.min(wide, 4) + lit * 0.6;
      if (k >= 6 && (!best || score > best.score)) best = { x, y, d, k, score };
    }
  }
  const [dx, dy] = D[best.d];
  const yaw = Math.atan2(-dx, -dy);
  const sx = -dy, sy = dx;
  const open = s.sightSolid(best.x + dx * 3 + sx, best.y + dy * 3 + sy) ? -1 : 1;
  const c = s.cs.find((q) => q.kind === 'concierge') ?? s.cs[0];
  const ivy = Math.min(best.k - 2.4, 3.6);
  const cz = Math.max(0.6, ivy - 2.3);
  const pos = { cx: best.x + 0.5 + dx * cz + sx * open * 0.5, cy: best.y + 0.5 + dy * cz + sy * open * 0.5, px: best.x + 0.5 + dx * ivy, py: best.y + 0.5 + dy * ivy, yaw, dx, dy, sx: sx * open, sy: sy * open, room: best.k - ivy };
  window.__hmArt = { pos, c: c.i };
  const hold = () => { const a = window.__hmArt, q = s.cs[a.c];
    p.x = a.pos.px; p.y = a.pos.py; p.yaw = a.pos.yaw; p.pitch = 0; p.flash = p.flashMax; s.flashT = 99;
    q.x = a.pos.cx; q.y = a.pos.cy; q.yaw = a.pos.yaw; q.state = 'hunt'; q.v = 0; q.stunT = 0; q.sees = true; q.alert = 0.6;
    for (const o of s.cs) if (o !== q) { o.x = -50; o.y = -50; } };
  window.__hmHold = setInterval(hold, 10); hold();
  return { n: g.def.n, type: g.def.type, w: g.def.w, kind: c.kind, run: best.k, open, score: +best.score.toFixed(1) };
}"""

FRAME = """(side) => {
  const g = window.__hollow, r = g.r, a = window.__hmArt, V = r.camera.position.constructor, P = a.pos;
  const tall = r.aspect < 1;
  // low in front of Ivy, a little to the open side, looking back up at her with the thing behind her
  const dist = Math.min(tall ? 2.3 : 2.0, P.room - 0.35);
  const pos = new V(P.px + P.dx * dist + P.sx * 0.38, tall ? 1.05 : 1.12, P.py + P.dy * dist + P.sy * 0.38);
  // wide shots keep the pair on the right, clear of the title on the left
  const lx = -P.dy, lz = P.dx, off = tall ? 0 : 0.95;
  const look = new V(P.px - P.dx * 1.2 + lx * off, tall ? 1.5 : 1.62, P.py - P.dy * 1.2 + lz * off);
  const shot = { pos, look, fov: tall ? 66 : 50, roll: -0.03 * side };
  g.cam.clearShots(); g.cam.cut(shot); g.cam.shot(shot, 0.01, 999);
  // a cold rim light behind the Concierge and a faint red one on its face, so it reads in the dark
  const L = r.heroLight.constructor;
  const rim = new L('#8ab0ff', 9, 4.5, 1.2); rim.position.set(P.cx - P.dx * 0.9, 2.3, P.cy - P.dy * 0.9); r.scene.add(rim);
  const face = new L('#ff5a4a', 2.2, 2.6, 1.4); face.position.set(P.cx + P.dx * 0.7, 1.0, P.cy + P.dy * 0.7); r.scene.add(face);
  return { tall, dist };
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
            pg.goto(f"http://localhost:{port}/play?g=hollowmere-grand&autoplay=1", wait_until="domcontentloaded", timeout=300000)
            pg.wait_for_function("window.__hollow && window.__hollow.s", timeout=300000)
            pg.wait_for_timeout(2500)
            print(name, pg.evaluate(STAGE, [stage, side]), flush=True)
            pg.wait_for_timeout(1500)
            print("  frame", pg.evaluate(FRAME, side), flush=True)
            pg.wait_for_timeout(1400)
            pg.evaluate("() => window.__hollow.pause(true)")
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
    text = "FLASH  /  HIDE  /  1000+ FLOORS" if tall else "FLASH  /  HIDE  /  CHECK OUT  /  1000+ FLOORS"
    band = Image.new("RGBA", (w, int(size * 2.1)), (14, 4, 6, 230))
    d = ImageDraw.Draw(band)
    d.line([(0, 0), (w, 0)], fill=(232, 80, 90, 255), width=max(2, w // 400))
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
