"""Lanternlost key art, made from the real game: loads a floor of the halls in headless Chrome (muted) at each art size
with only the game canvas showing, finds a long straight run of open floor, stands Wren at one end with her lantern
up and the floor's hunter at the other end in her beam, a glimmer or two on the carpet between them, then freezes
the moment and frames it from above — and lays the 3D title (scripts/art/out/titles/lanternlost.png from
make_titles.py) and a tag line on top: card.webp (600x800), cover.webp (1280x720), poster.webp (1000x1500), og.jpg
(1200x630), and the small cover and poster.

usage: PORT=3002 python scripts/art/lantern_art.py [capture] [build]      (TRY=1,61,201 SIZE=cover to try stages)
"""
import os
import sys

from PIL import Image, ImageDraw, ImageEnhance, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "lanternlost")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "lantern")
TITLE = os.path.join(ROOT, "scripts", "art", "out", "titles", "lanternlost.png")
# (width, height, stage, zoom)
SIZES = {"cover": (1280, 720, 7, 2.0), "og": (1200, 630, 7, 2.0), "card": (600, 800, 12, 1.5), "poster": (1000, 1500, 9, 1.45)}

ONLY_CANVAS = """() => { document.body.style.visibility = 'hidden';
  const st = document.createElement('style'); st.textContent = 'nextjs-portal, [data-nextjs-toast] { display: none !important; }'; document.head.appendChild(st);
  const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
  if (c) c.style.visibility = 'visible'; }"""

# a long straight run of open floor: Wren at one end (in the light), the hunter at the other (in the dark, in her beam)
STAGE = """([n, tall]) => {
  const g = window.__lantern;
  g.load(n, true);
  const s = g.s, L = s.L, W = L.W, H = L.H, p = s.p;
  s.auto = false; s.mx = 0; s.my = 0;
  const open = (x, y) => x > 0 && y > 0 && x < W - 1 && y < H - 1 && L.t[y * W + x] === 1 && !L.block[y * W + x];
  const D = [[1, 0], [-1, 0], [0, -1], [0, 1]];
  let best = null;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (!open(x, y)) continue;
    for (let d = 0; d < 4; d++) {
      const [dx, dy] = D[d];
      let k = 1; while (k < 8 && open(x + dx * k, y + dy * k)) k++;
      if (k < 5) continue;
      const sx = -dy, sy = dx;
      let wide = 0; for (let j = 0; j < k; j++) wide += (open(x + dx * j + sx, y + dy * j + sy) ? 1 : 0) + (open(x + dx * j - sx, y + dy * j - sy) ? 1 : 0);
      const litMe = s.litAt(x + 0.5, y + 0.5) ? 1 : 0, darkFar = s.litAt(x + dx * 4 + 0.5, y + dy * 4 + 0.5) ? 0 : 1;
      const score = Math.min(k, 7) * 1.5 + Math.min(wide, 8) * 0.5 + litMe * 2 + darkFar * 3 + (d < 2 ? 6 : 0);
      if (!best || score > best.score) best = { x, y, d, k, score };
    }
  }
  const [dx, dy] = D[best.d];
  const face = Math.atan2(dy, dx), far = Math.min(best.k - 1.2, tall ? 3.3 : 3.8);
  const m = s.ms.find((q) => q.kind !== 'watcher' && q.kind !== 'echo' && q.kind !== 'mimic') ?? s.ms[0];
  const pos = { px: best.x + 0.5, py: best.y + 0.5, mx: best.x + 0.5 + dx * far, my: best.y + 0.5 + dy * far, face };
  // a glimmer and a token on the floor between you
  const its = L.items.filter((it) => !it.taken && (it.kind === 'glimmer' || it.kind === 'token')).slice(0, 2);
  its.forEach((it, j) => { const t = 1.4 + j * 1.1, o = j ? -0.7 : 0.75; it.x = pos.px + dx * t - dy * o; it.y = pos.py + dy * t + dx * o; });
  window.__lnArt = { pos, m: m.i };
  const hold = () => { const a = window.__lnArt, q = s.ms[a.m];
    p.x = a.pos.px; p.y = a.pos.py; p.face = a.pos.face; p.vx = 0; p.vy = 0; p.battery = 1; p.hidden = -1;
    q.x = a.pos.mx; q.y = a.pos.my; q.face = a.pos.face + Math.PI; q.state = 'hunt'; q.v = 0.4; q.alert = 0.7;
    for (const o of s.ms) if (o !== q && o.kind !== 'watcher') { o.x = -50; o.y = -50; } };
  window.__lnHold = setInterval(hold, 10); hold();
  return { n: g.def.n, type: g.def.type, w: g.def.w, kind: m.kind, run: best.k, dir: best.d, score: +best.score.toFixed(1) };
}"""

FRAME = """([zoom, tall]) => {
  const g = window.__lantern, a = window.__lnArt;
  // the action sits right of centre on the wide sizes (the title is on the left) and low on the tall ones (the title is on top)
  const cx = (a.pos.px + a.pos.mx) / 2 - (tall ? 0 : 2.4 / zoom), cy = (a.pos.py + a.pos.my) / 2 - 0.45 - (tall ? 2.6 / zoom : 0);
  const shot = { x: cx, y: cy, zoom, rot: tall ? 0 : -0.02 };
  g.cam.clearShots(); g.cam.cut(shot); g.cam.shot(shot, 0.01, 999);
  // the in-game look (the full dark of the halls, the floor seen dimly), not the softer title screen
  g.phase = 'intro'; g.phaseT = -1000;
  return shot;
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    port = os.environ.get("PORT", "3002")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--enable-gpu-rasterization", "--use-angle=d3d11"])
        jobs = list(SIZES.items())
        if os.environ.get("TRY"):
            w0, h0, _, z0 = SIZES[os.environ.get("SIZE", "cover")]
            jobs = [(f"try_{os.environ.get('SIZE', 'cover')}_{n}", (w0, h0, int(n), z0)) for n in os.environ["TRY"].split(",")]
        for name, (w, h, stage, zoom) in jobs:
            if os.environ.get("ONLY") and name not in os.environ["ONLY"].split(","):
                continue
            tall = h > w
            pg = b.new_page(viewport={"width": w // 2, "height": h // 2}, device_scale_factor=2)
            pg.goto(f"http://localhost:{port}/play?g=lanternlost&autoplay=1", wait_until="domcontentloaded", timeout=300000)
            pg.wait_for_function("window.__lantern && window.__lantern.s", timeout=300000)
            pg.wait_for_timeout(2500)
            print(name, pg.evaluate(STAGE, [stage, tall]), flush=True)
            pg.wait_for_timeout(600)
            print("  frame", pg.evaluate(FRAME, [zoom, tall]), flush=True)
            pg.wait_for_timeout(1600)
            pg.evaluate("() => window.__lantern.pause(true)")
            pg.wait_for_timeout(300)
            pg.evaluate(ONLY_CANVAS)
            pg.wait_for_timeout(400)
            pg.screenshot(path=os.path.join(SHOTS, f"{name}.png"))
            pg.close()
        b.close()


TAG_FONT = os.path.join(ROOT, "scripts", "art", "fonts", "Silkscreen-Bold.ttf")


def logo(width):
    t = Image.open(TITLE).convert("RGBA")
    k = width / t.width
    return t.resize((int(t.width * k), int(t.height * k)), Image.LANCZOS)


def tagline(w, tall=False):
    size = max(14, int(w / (26 if tall else 44)))
    f = ImageFont.truetype(TAG_FONT, size)
    text = "HIDE  /  SEEK  /  1000+ STAGES" if tall else "KEEP THE LIGHT  /  FIND THE LIFT  /  1000+ STAGES"
    band = Image.new("RGBA", (w, int(size * 2.2)), (10, 8, 3, 232))
    d = ImageDraw.Draw(band)
    d.line([(0, 0), (w, 0)], fill=(255, 210, 90, 255), width=max(2, w // 400))
    d.text((w // 2, band.height // 2 + 1), text, font=f, fill=(255, 246, 214), anchor="mm")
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
            d.line([(0, y), (w, y)], fill=(5, 4, 2, int(255 * k)))
    out = im.convert("RGBA")
    out.alpha_composite(ov)
    return out


def shade_left(im, frac=0.5, strength=0.6):
    w, h = im.size
    ov = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for x in range(int(w * frac)):
        d.line([(x, 0), (x, h)], fill=(5, 4, 2, int(255 * strength * (1 - x / (w * frac)))))
    out = im.convert("RGBA")
    out.alpha_composite(ov)
    return out


def build():
    os.makedirs(OUT, exist_ok=True)
    for name, (w, h, _, _) in SIZES.items():
        shot = Image.open(os.path.join(SHOTS, f"{name}.png")).convert("RGB").resize((w, h), Image.LANCZOS)
        shot = ImageEnhance.Brightness(ImageEnhance.Contrast(shot).enhance(1.05)).enhance(1.08)
        tall = h > w
        im = shade_band(shot, 0.3 if tall else 0.38, 0.14 if tall else 0.0, 0.62)
        if not tall:
            im = shade_left(im, 0.5, 0.45)
        lg = logo(int(w * (0.88 if tall else 0.5)))
        im.alpha_composite(lg, ((w - lg.width) // 2 if tall else int(w * 0.02), int(h * 0.04)))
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
