"""Rustbowl Derby key art, made from the real game: captures a few derbies (headless Chrome, muted) at each art size with
only the game canvas showing — the autopilot drives until rival cars are charging just ahead of yours, then the match is
frozen and the camera set to a low three-quarter cinematic angle behind your car as it rams into the pack, the dust,
tyre walls and grandstands around them — and lays the 3D title (scripts/art/out/titles/rustbowl-derby.png from
make_titles.py) and a tag line on top: card.webp (600x800), cover.webp (1280x720), poster.webp (1000x1500), og.jpg
(1200x630), and the small cover and poster.

usage: PORT=3002 python scripts/art/rustbowl_art.py [capture] [build]
"""
import os
import re
import sys

from PIL import Image, ImageDraw, ImageEnhance, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "rustbowl-derby")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "rustbowl")
TITLE = os.path.join(ROOT, "scripts", "art", "out", "titles", "rustbowl-derby.png")
# (width, height, stage, yaw side): Last Car Standing derbies with a big field
SIZES = {"cover": (1280, 720, 612, 1), "og": (1200, 630, 612, 1), "card": (600, 800, 612, -1), "poster": (1000, 1500, 62, 1)}

ONLY_CANVAS = """() => { document.body.style.visibility = 'hidden';
  const st = document.createElement('style'); st.textContent = 'nextjs-portal, [data-nextjs-toast] { display: none !important; }'; document.head.appendChild(st);
  const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
  if (c) c.style.visibility = 'visible'; }"""

# your car on the ground, moving, with open floor ahead (so the staged rivals stand inside the arena)
READY = """() => { const s = window.__rustbowl, m = s.m, me = m.me, P = m.A.poly;
  if (!me.alive || me.y > 0.3 || m.A.track) return false;
  const inP = (x, z) => { let o = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) o = !o; } return o; };
  const fx = Math.sin(me.a), fz = Math.cos(me.a), rx = -Math.cos(me.a), rz = Math.sin(me.a);
  for (const [f, r] of [[6, 0], [12, 5], [12, -5], [19, 7], [19, -7], [24, 0], [-10, 0]]) if (!inP(me.x + fx * f + rx * r, me.z + fz * f + rz * r)) return false;
  return Math.hypot(me.vx, me.vz) > 8; }"""

FRAME = """(k) => {
  const s = window.__rustbowl, r = s.r, m = s.m, me = m.me;
  s.pause(true);
  for (const t of r.texts) t.sp.visible = false;
  r.tags = false;
  // stage the hit: your car T-bones a rival, two more charge in from ahead, the rest are moved off
  const fx = Math.sin(me.a), fz = Math.cos(me.a), rx = -Math.cos(me.a), rz = Math.sin(me.a);
  const rivals = m.cars.filter((c) => !c.me && c.alive && !c.boss);
  const put = (c, f, sd, a) => { c.x = me.x + fx * f + rx * sd; c.z = me.z + fz * f + rz * sd; c.a = a; c.y = 0; c.vx = 0; c.vz = 0; };
  rivals.forEach((c, i) => {
    if (i === 0) put(c, me.hl + c.hw + 0.25, 0.4 * k, me.a + Math.PI / 2 * k);
    else if (i === 1) put(c, 11, 4.6 * k, Math.atan2(me.x - (me.x + fx * 11 + rx * 4.6 * k), me.z - (me.z + fz * 11 + rz * 4.6 * k)) + 0.25 * k);
    else if (i === 2) put(c, 17, -6 * k, me.a + Math.PI - 0.5 * k);
    else if (i === 3) put(c, 23, 2 * k, me.a + Math.PI + 0.9);
    else { c.x += 900; c.z += 900; }
  });
  for (const c of m.cars) c.hitT = 9;
  const tall = r.aspect < 1;
  // low behind and to one side of your car, looking past it at the hit and the pack
  s.cam.clearShots();
  s.cam.cut({ yaw: (tall ? 0.38 : 0.5) * k, pitch: tall ? 0.22 : 0.16, dist: tall ? 10 : 9, look: tall ? 3.5 : 5, lift: tall ? 1.2 : 0.8, fov: tall ? 56 : 46, roll: -0.03 * k, upK: 0 });
  return { n: s.def.n, type: s.def.type, rivals: rivals.length };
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
            pg.goto(f"http://localhost:{port}/play?g=rustbowl-derby", wait_until="domcontentloaded", timeout=180000)
            pg.wait_for_function("window.__rustbowl && window.__rustbowl.m", timeout=180000)
            pg.wait_for_timeout(3000)
            pg.locator("button", has_text=re.compile(r"SMASH|CONTINUE")).first.click()
            pg.evaluate("(n) => { const s = window.__rustbowl; s.autopilot(true); s.start(n); }", stage)
            pg.wait_for_function("window.__rustbowl.phase === 'play'", timeout=180000)
            pg.evaluate("() => window.__rustbowl.autopilot(true)")
            pg.wait_for_timeout(2500)
            for _ in range(600):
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


TAG_FONT = os.path.join(ROOT, "scripts", "art", "fonts", "BlackOpsOne-Regular.ttf")


def logo(width):
    t = Image.open(TITLE).convert("RGBA")
    k = width / t.width
    return t.resize((int(t.width * k), int(t.height * k)), Image.LANCZOS)


def tagline(w):
    size = max(14, int(w / 42))
    f = ImageFont.truetype(TAG_FONT, size)
    text = "RAM  /  CRUMPLE  /  WRECK  /  1000+ STAGES"
    band = Image.new("RGBA", (w, int(size * 2.1)), (14, 8, 4, 225))
    d = ImageDraw.Draw(band)
    d.line([(0, 0), (w, 0)], fill=(255, 138, 26, 255), width=max(2, w // 400))
    d.text((w // 2, band.height // 2 + 1), text, font=f, fill=(255, 238, 214), anchor="mm")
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
            d.line([(0, y), (w, y)], fill=(14, 6, 2, int(255 * k)))
    out = im.convert("RGBA")
    out.alpha_composite(ov)
    return out


def build():
    os.makedirs(OUT, exist_ok=True)
    for name, (w, h, _, _) in SIZES.items():
        shot = Image.open(os.path.join(SHOTS, f"{name}.png")).convert("RGB").resize((w, h), Image.LANCZOS)
        shot = ImageEnhance.Contrast(ImageEnhance.Color(shot).enhance(1.1)).enhance(1.06)
        tall = h > w
        im = shade_band(shot, 0.34 if tall else 0.42, 0.14 if tall else 0.0, 0.62)
        lg = logo(int(w * (0.88 if tall else 0.46)))
        im.alpha_composite(lg, ((w - lg.width) // 2 if tall else int(w * 0.02), int(h * (0.035 if tall else 0.035))))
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
