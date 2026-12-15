"""Skydart key art, made from the real game: captures a few Sky Races (headless Chrome, muted) at each art size with
only the game canvas showing — the autopilot flies until the course ahead is open, the rival paper planes are moved in
just ahead and beside yours (their wingtip trails grow for a moment), then the flight is frozen and the camera set to a
low three-quarter cinematic angle behind your plane as it chases the pack down the canyon — and lays the 3D title
(scripts/art/out/titles/skydart-flight.png from make_titles.py) and a tag line on top: card.webp (600x800),
cover.webp (1280x720), poster.webp (1000x1500), og.jpg (1200x630), and the small cover and poster.

usage: PORT=3002 python scripts/art/skydart_art.py [capture] [build]
"""
import os
import re
import sys

from PIL import Image, ImageDraw, ImageEnhance, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "skydart-flight")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "skydart")
TITLE = os.path.join(ROOT, "scripts", "art", "out", "titles", "skydart-flight.png")
# (width, height, stage, yaw side): Sky Races — Redrock Canyon, Palm Isles, Breezy Meadows
SIZES = {"cover": (1280, 720, 56, 1), "og": (1200, 630, 56, 1), "card": (600, 800, 61, -1), "poster": (1000, 1500, 34, 1)}

ONLY_CANVAS = """() => { document.body.style.visibility = 'hidden';
  const st = document.createElement('style'); st.textContent = 'nextjs-portal, [data-nextjs-toast] { display: none !important; }'; document.head.appendChild(st);
  const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
  if (c) c.style.visibility = 'visible'; }"""

# flying, no crash blink, and no obstacle in the next 40 m (so the staged pack flies in open air)
READY = """() => { const s = window.__skydart, f = s.f, me = f.me;
  if (me.inv > 0 || me.inWind || me.boosting || me.s < 260 || me.s > f.c.finish - 400) return false;
  for (const w of f.c.winds) if (me.s > w.s0 - 40 && me.s < w.s1 + 10) return false;
  for (const o of f.obs) { if (o.s < me.s - 30 || o.s > me.s + 70) continue; return false; }
  return true; }"""

STAGE = """(k) => {
  const s = window.__skydart, f = s.f, me = f.me, r = s.r, c = f.c;
  const at = (a, x) => { const q = Math.min(Math.max(x / 2, 0), a.length - 1.001), i = Math.floor(q), t = q - i; return a[i] + (a[i + 1] - a[i]) * t; };
  r.tags = false;
  const rivals = f.planes.filter((p) => !p.me);
  const offs = [[5.5, 1.5 * k, 0.6], [10, -1.9 * k, 1.0], [3.8, -2.7 * k, -0.1], [15, 0.5 * k, 1.5], [21, -0.8 * k, 0.5]];
  window.__sdArt = { offs };
  rivals.forEach((p, i) => {
    const o = offs[i];
    if (!o) { p.s = me.s - 200; return; }
    p.s = me.s + o[0]; p.u = me.u + o[1]; p.h = me.h + o[2]; p.v = me.v;
    // the lane and height the rival steers for, so it holds this spot instead of drifting back to the course line
    p.lane = (me.u + o[1] - at(c.su, p.s + 8)) / 0.45; p.hOff = (me.h + o[2] - at(c.sh, p.s + 8)) / 0.5;
  });
  r.trailReset();
  return { n: s.def.n, type: s.def.type, rivals: rivals.length };
}"""

FRAME = """(k) => {
  const s = window.__skydart, r = s.r;
  s.pause(true);
  const tall = r.aspect < 1;
  // the rivals drift a little while their trails grow: put each back on its mark, trail and all
  const me0 = s.f.me, offs = window.__sdArt.offs, V = r.camera.position.constructor;
  let i = 0;
  s.f.planes.forEach((p) => {
    if (p.me) return;
    const o = offs[i++]; if (!o) return;
    const a = r.at(p.s, p.u, p.h, new V());
    p.u = me0.u + o[1]; p.h = me0.h + o[2];
    const d = r.at(p.s, p.u, p.h, new V()).sub(a);
    const v = r.planes.find((x) => x.p === p);
    if (v) { v.pos.add(d); for (const t of v.trails) for (const q of t.pts) q.add(d); }
  });
  // close behind and a touch to one side of your plane, looking up the course at the pack
  // tall frames keep the game's own portrait chase camera (made for that shape), wide ones get a closer side angle
  if (tall) return [];
  s.cam.clearShots();
  s.cam.cut({ yaw: (tall ? 0.2 : 0.26) * k, pitch: tall ? 0.17 : 0.13, dist: tall ? 3.9 : 3.4, look: 16, lift: tall ? 1.6 : 1.1, fov: tall ? 60 : 50, roll: -0.05 * k, upK: 0 });
  const me = s.f.me;
  return s.f.planes.filter((p) => !p.me && p.s > me.s - 50).map((p) => ({ ds: +(p.s - me.s).toFixed(1), du: +(p.u - me.u).toFixed(1), dh: +(p.h - me.h).toFixed(1) }));
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    port = os.environ.get("PORT", "3002")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--enable-gpu-rasterization", "--use-angle=d3d11"])
        jobs = list(SIZES.items())
        if os.environ.get("TRY"):  # try a few stages at one size: TRY=56,706 SIZE=cover
            w0, h0, _, sd = SIZES[os.environ.get("SIZE", "cover")]
            jobs = [(f"try_{os.environ.get('SIZE', 'cover')}_{n}", (w0, h0, int(n), sd)) for n in os.environ["TRY"].split(",")]
        for name, (w, h, stage, side) in jobs:
            if os.environ.get("ONLY") and name not in os.environ["ONLY"].split(","):
                continue
            pg = b.new_page(viewport={"width": w // 2, "height": h // 2}, device_scale_factor=2)
            pg.goto(f"http://localhost:{port}/play?g=skydart-flight", wait_until="domcontentloaded", timeout=300000)
            pg.wait_for_function("window.__skydart && window.__skydart.f", timeout=300000)
            pg.wait_for_timeout(3000)
            pg.locator("button", has_text=re.compile(r"FLY|CONTINUE")).first.click()
            pg.evaluate("(n) => { const s = window.__skydart; s.autopilot(true); s.start(n); }", stage)
            pg.wait_for_function("window.__skydart.phase === 'play'", timeout=180000)
            pg.evaluate("() => window.__skydart.autopilot(true)")
            pg.wait_for_timeout(4000)
            for _ in range(900):
                if pg.evaluate(READY):
                    break
                pg.wait_for_timeout(100)
            print(name, pg.evaluate(STAGE, side), flush=True)
            pg.wait_for_timeout(int(os.environ.get("GROW", "350")))
            print("  rivals", pg.evaluate(FRAME, side), flush=True)
            pg.wait_for_timeout(700)
            pg.evaluate(ONLY_CANVAS)
            pg.wait_for_timeout(400)
            pg.screenshot(path=os.path.join(SHOTS, f"{name}.png"))
            pg.close()
        b.close()


TAG_FONT = os.path.join(ROOT, "scripts", "art", "fonts", "LuckiestGuy-Regular.ttf")


def logo(width):
    t = Image.open(TITLE).convert("RGBA")
    k = width / t.width
    return t.resize((int(t.width * k), int(t.height * k)), Image.LANCZOS)


def tagline(w, tall=False):
    size = max(14, int(w / (22 if tall else 40)))
    f = ImageFont.truetype(TAG_FONT, size)
    text = "GLIDE  /  DIVE  /  1000+ STAGES" if tall else "GLIDE  /  DIVE  /  THREAD THE GAPS  /  1000+ STAGES"
    band = Image.new("RGBA", (w, int(size * 2.1)), (8, 24, 56, 225))
    d = ImageDraw.Draw(band)
    d.line([(0, 0), (w, 0)], fill=(122, 208, 255, 255), width=max(2, w // 400))
    d.text((w // 2, band.height // 2 + 2), text, font=f, fill=(240, 250, 255), anchor="mm")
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
            d.line([(0, y), (w, y)], fill=(4, 14, 36, int(255 * k)))
    out = im.convert("RGBA")
    out.alpha_composite(ov)
    return out


def build():
    os.makedirs(OUT, exist_ok=True)
    for name, (w, h, _, _) in SIZES.items():
        shot = Image.open(os.path.join(SHOTS, f"{name}.png")).convert("RGB").resize((w, h), Image.LANCZOS)
        shot = ImageEnhance.Contrast(ImageEnhance.Color(shot).enhance(1.08)).enhance(1.05)
        tall = h > w
        im = shade_band(shot, 0.32 if tall else 0.4, 0.14 if tall else 0.0, 0.5)
        lg = logo(int(w * (0.86 if tall else 0.46)))
        im.alpha_composite(lg, ((w - lg.width) // 2 if tall else int(w * 0.02), int(h * 0.035)))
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
