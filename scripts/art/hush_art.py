"""Hushwater key art, made from the real game: loads a stage in headless Chrome (muted) at each art size with only the
game canvas showing and lets the runner cross the flooded hall by itself (the title screen's run). The moment it is in
the air between two tiles it freezes: the Murk breaks the surface under the jump with its jaw open, and the camera sits
low over the water off to one side (the runner, the Murk, the hall behind). Then the 3D title
(scripts/art/out/titles/hushwater.png from make_titles.py) and a tag line go on top: card.webp (600x800),
cover.webp (1280x720), poster.webp (1000x1500), og.jpg (1200x630), plus the small cover and poster.

usage: PORT=3006 python scripts/art/hush_art.py [capture] [build]      (TRY=4,154,352 SIZE=cover to try stages)
"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageEnhance, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "hushwater")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "hush")
TITLE = os.path.join(ROOT, "scripts", "art", "out", "titles", "hushwater.png")
# (width, height, stage, side, skin)
SIZES = {"cover": (1280, 720, 4, 1, "drift"), "og": (1200, 630, 4, 1, "drift"),
         "card": (600, 800, 504, -1, "tide"), "poster": (1000, 1500, 454, 1, "ember")}

ONLY_CANVAS = """() => { document.body.style.visibility = 'hidden';
  const st = document.createElement('style'); st.textContent = 'nextjs-portal, [data-nextjs-toast] { display: none !important; }'; document.head.appendChild(st);
  const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
  if (c) c.style.visibility = 'visible'; }"""

STAGE = """(n) => { const g = window.__hushwater; g.load(n, true); return { n: g.def.n, kind: g.def.kind, w: g.def.w, twist: g.def.twist }; }"""
# the runner in the air, going up or near the top of the jump, open water underneath
AIM = """() => { const g = window.__hushwater, s = g.s, me = s.me;
  if (!s || s.t < 2.5 || me.mode !== 'dry' || me.ground >= 0) return false;
  if (me.airT < 0.1 || me.vy < -1.2 || me.y - s.water < 0.9) return false;
  return true; }"""

FRAME = """([side, LOOKSIDE, AH, OUT, CY, LY, MX, MR, MY]) => {
  const g = window.__hushwater, r = g.r, s = g.s, me = s.me, V = r.camera.position.constructor;
  g.pause(true);
  const tall = r.aspect < 1;
  const sp = Math.hypot(me.vx, me.vz) || 1;
  const fx = me.vx / sp, fz = me.vz / sp, rx = -fz * side, rz = fx * side;
  // behind the runner, off to one side and above it: the runner in the air over the gap, the flooded hall ahead
  const back = tall ? AH * 1.2 : AH, out = tall ? OUT * 0.7 : OUT;
  const pos = new V(me.x - fx * back + rx * out, me.y + CY, me.z - fz * back + rz * out);
  const off = tall ? 0.0 : 0.8;
  const look = new V(me.x + fx * 3.2 - rx * off * LOOKSIDE, me.y + LY, me.z + fz * 3.2 - rz * off * LOOKSIDE);
  // the Murk right under the jump, breaking the surface, its face turned up at the runner and the lens
  const m = s.murks[0];
  if (m) {
    const ow = s.openWater(me.x + fx * MX + rx * MR, me.z + fz * MX + rz * MR);
    m.x = ow[0]; m.z = ow[1]; m.y = MY;
    const tx = me.x * 0.5 + pos.x * 0.5, tz = me.z * 0.5 + pos.z * 0.5;
    m.yaw = Math.atan2(-(tx - m.x), -(tz - m.z)); m.st = 'lunge'; m.vx = 0; m.vz = 0;
    for (const o of s.murks) if (o !== m) { o.x = -999; o.z = -999; }
  }
  const shot = { pos, look, fov: tall ? 66 : 56, roll: -0.03 * side };
  g.cam.clearShots(); g.cam.cut(shot); g.cam.shot(shot, 0.01, 999);
  return { tall, y: +me.y.toFixed(2), water: s.water, kind: g.def.kind, murk: m ? [+m.x.toFixed(1), +m.z.toFixed(1)] : null, me: [+me.x.toFixed(1), +me.z.toFixed(1)] };
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    port = os.environ.get("PORT", "3006")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--enable-gpu-rasterization", "--use-angle=d3d11"])
        jobs = list(SIZES.items())
        if os.environ.get("TRY"):
            w0, h0, _, sd, skin = SIZES[os.environ.get("SIZE", "cover")]
            jobs = [(f"try_{os.environ.get('SIZE', 'cover')}_{n}", (w0, h0, int(n), sd, skin)) for n in os.environ["TRY"].split(",")]
        for name, (w, h, stage, side, skin) in jobs:
            if os.environ.get("ONLY") and name not in os.environ["ONLY"].split(","):
                continue
            ctx = b.new_context(viewport={"width": w // 2, "height": h // 2}, device_scale_factor=2)
            save = {"state": {"skin": skin, "owned": ["drift", skin], "best": 400, "stage": 1, "tips": ["move", "jump", "water", "sprint", "hunt", "deep", "dark", "valves", "flood", "current", "chase"]}, "version": 1}
            ctx.add_init_script(f"localStorage.setItem('momoblobs-hushwater', {json.dumps(json.dumps(save))})")
            pg = ctx.new_page()
            pg.goto(f"http://localhost:{port}/play?g=hushwater&autoplay=1", wait_until="load", timeout=300000)
            pg.wait_for_function("window.__hushwater && window.__hushwater.s", timeout=300000)
            pg.wait_for_timeout(2000)
            print(name, pg.evaluate(STAGE, stage), flush=True)
            try:
                pg.wait_for_function(AIM, timeout=90000, polling="raf")
            except Exception:
                print("  no jump found, taking what is there", flush=True)
            E = lambda k, d: float(os.environ.get(k, d))
            print("  frame", pg.evaluate(FRAME, [side, E("LOOKSIDE", "1"), E("AH", "4.6"), E("OUT", "1.5"), E("CY", "1.0"), E("LY", "-0.5"), E("MX", "1.2"), E("MR", "-1.0"), E("MY", "0.25")]), flush=True)
            pg.wait_for_timeout(900)
            pg.evaluate(ONLY_CANVAS)
            pg.wait_for_timeout(400)
            pg.screenshot(path=os.path.join(SHOTS, f"{name}.png"))
            ctx.close()
        b.close()


TAG_FONT = os.path.join(ROOT, "scripts", "art", "fonts", "Fredoka-Bold.ttf")


def logo(width):
    t = Image.open(TITLE).convert("RGBA")
    k = width / t.width
    return t.resize((int(t.width * k), int(t.height * k)), Image.LANCZOS)


def tagline(w, tall=False):
    size = max(13, int(w / (24 if tall else 44)))
    f = ImageFont.truetype(TAG_FONT, size)
    text = "DON'T TOUCH THE WATER  ·  1000+ STAGES" if tall else "DON'T TOUCH THE WATER  ·  20 FLOODED WORLDS  ·  1000+ STAGES"
    band = Image.new("RGBA", (w, int(size * 2.0)), (4, 26, 38, 230))
    d = ImageDraw.Draw(band)
    d.line([(0, 0), (w, 0)], fill=(90, 232, 255, 255), width=max(3, w // 320))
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
            d.line([(0, y), (w, y)], fill=(2, 18, 30, int(255 * k)))
    out = im.convert("RGBA")
    out.alpha_composite(ov)
    return out


def build():
    os.makedirs(OUT, exist_ok=True)
    for name, (w, h, *_rest) in SIZES.items():
        shot = Image.open(os.path.join(SHOTS, f"{name}.png")).convert("RGB").resize((w, h), Image.LANCZOS)
        shot = ImageEnhance.Color(ImageEnhance.Contrast(shot).enhance(1.08)).enhance(1.08)
        tall = h > w
        im = shade_band(shot, 0.3 if tall else 0.36, 0.12 if tall else 0.0, 0.55)
        lg = logo(int(w * (0.88 if tall else 0.5)))
        im.alpha_composite(lg, ((w - lg.width) // 2 if tall else int(w * 0.025), int(h * 0.04)))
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
