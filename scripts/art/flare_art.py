"""Flarepoint Heroes key art, made from the real game: loads a stage in headless Chrome (muted) at each art size with
only the game canvas showing and lets the heroes fight it out by themselves. The moment your hero is firing at a rival
across the arena it freezes and frames your hero from in front and to one side (the hero, the gun, the muzzle flash, the
arena behind), then lays the 3D title (scripts/art/out/titles/flarepoint-heroes.png from make_titles.py) and a tag
line on top: card.webp (600x800), cover.webp (1280x720), poster.webp (1000x1500), og.jpg (1200x630), plus the small
cover and poster.

usage: PORT=3006 python scripts/art/flare_art.py [capture] [build]      (TRY=31,61,551 SIZE=cover to try stages)
"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageEnhance, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "flarepoint-heroes")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "flare")
TITLE = os.path.join(ROOT, "scripts", "art", "out", "titles", "flarepoint-heroes.png")
# (width, height, stage, side, hero, gun)
SIZES = {"cover": (1280, 720, 13, 1, "sora", "striker"), "og": (1200, 630, 13, 1, "sora", "striker"),
         "card": (600, 800, 306, -1, "brix", "brute"), "poster": (1000, 1500, 754, 1, "nova", "ranger")}

ONLY_CANVAS = """() => { document.body.style.visibility = 'hidden';
  const st = document.createElement('style'); st.textContent = 'nextjs-portal, [data-nextjs-toast] { display: none !important; }'; document.head.appendChild(st);
  const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
  if (c) c.style.visibility = 'visible'; }"""

# the heroes fight by themselves (the title screen's match), nobody on your hero's team goes down for the shot
STAGE = """(n) => { const g = window.__flarepoint; g.load(n, true); return { n: g.def.n, mode: g.def.mode, a: g.def.a, hero: g.s.me.hero }; }"""
# your hero on the ground, firing at a rival 7-18 m ahead, nothing in between
AIM = """(side) => { const g = window.__flarepoint, s = g.s, me = s.me, m = s.m;
  if (s.t < 6 || !me.alive || !me.ground || me.fireT <= 0.02) return false;
  const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw);
  for (const e of s.actors) {
    if (!e.alive || e.team === me.team || e.kind !== 'hero') continue;
    const dx = e.x - me.x, dz = e.z - me.z, d = Math.hypot(dx, dz);
    if (d < 7 || d > 18 || (dx * fx + dz * fz) / d < 0.94) continue;
    // a clear line to the rival, and room for the camera out in front of the hero
    const ey = me.y + 1.4, fy = e.y + 1.2 - ey, L = Math.hypot(dx, fy, dz);
    if (m.ray(me.x, ey, me.z, dx / L, fy / L, dz / L, L) < L - 0.5) continue;
    const tall = g.r.aspect < 1, ahead = tall ? 3.0 : 2.6, out = tall ? 1.6 : 2.0, rx = -fz * side, rz = fx * side;
    const cx = fx * ahead + rx * out, cz = fz * ahead + rz * out, cl = Math.hypot(cx, cz);
    if (m.ray(me.x, me.y + 1.0, me.z, cx / cl, 0, cz / cl, cl + 1.2) < cl + 1.0) continue;
    window.__artFoe = e.id; return true;
  }
  return false; }"""

FRAME = """([side, LOOKSIDE]) => {
  const g = window.__flarepoint, r = g.r, s = g.s, me = s.me, V = r.camera.position.constructor;
  g.pause(true);
  const tall = r.aspect < 1;
  const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw), rx = -fz * side, rz = fx * side;
  // in front of the hero and off to one side, a little low: the hero, the gun and its flash, the arena behind
  const ahead = tall ? 3.0 : 2.6, out = tall ? 1.6 : 2.0;
  const pos = new V(me.x + fx * ahead + rx * out, me.y + (tall ? 1.0 : 0.95), me.z + fz * ahead + rz * out);
  // wide frames: the look runs past the hero, so it stands off to one side of the frame
  const off = tall ? 0.25 : 1.15;
  const look = new V(me.x + rx * off * LOOKSIDE - fx * 0.6, me.y + (tall ? 1.35 : 1.2), me.z + rz * off * LOOKSIDE - fz * 0.6);
  // nobody stands between the hero and the camera
  for (const q of s.actors) {
    if (q === me) continue;
    const ax = pos.x - me.x, az = pos.z - me.z, L2 = ax * ax + az * az;
    const t = Math.max(0, Math.min(1, ((q.x - me.x) * ax + (q.z - me.z) * az) / L2));
    if (Math.hypot(q.x - me.x - ax * t, q.z - me.z - az * t) < 1.2 && t > 0.05) { q.x = -999; q.z = -999; q.y = -99; }
  }
  // a clean frame: no debris or sparks in the lens, no other shots streaking right past it
  r.cb.length = 0; r.sparks.clear();
  r.tr = r.tr.filter((t) => { const ab = t.b.clone().sub(t.a), k = Math.max(0, Math.min(1, pos.clone().sub(t.a).dot(ab) / Math.max(1e-6, ab.lengthSq()))); return t.a.clone().addScaledVector(ab, k).distanceTo(pos) > 3.5; });
  const shot = { pos, look, fov: tall ? 60 : 50, roll: 0.025 * side };
  g.cam.clearShots(); g.cam.cut(shot); g.cam.shot(shot, 0.01, 999);
  return { tall, foe: window.__artFoe, yaw: +me.yaw.toFixed(2) };
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    port = os.environ.get("PORT", "3006")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--ignore-gpu-blocklist", "--enable-gpu-rasterization", "--use-angle=d3d11"])
        jobs = list(SIZES.items())
        if os.environ.get("TRY"):
            w0, h0, _, sd, hero, gun = SIZES[os.environ.get("SIZE", "cover")]
            jobs = [(f"try_{os.environ.get('SIZE', 'cover')}_{n}", (w0, h0, int(n), sd, hero, gun)) for n in os.environ["TRY"].split(",")]
        for name, (w, h, stage, side, hero, gun) in jobs:
            if os.environ.get("ONLY") and name not in os.environ["ONLY"].split(","):
                continue
            ctx = b.new_context(viewport={"width": w // 2, "height": h // 2}, device_scale_factor=2)
            save = {"state": {"hero": hero, "gun": gun, "best": 400, "stage": 1}, "version": 1}
            ctx.add_init_script(f"localStorage.setItem('momoblobs-flarepoint', {json.dumps(json.dumps(save))})")
            pg = ctx.new_page()
            pg.goto(f"http://localhost:{port}/play?g=flarepoint-heroes&autoplay=1", wait_until="load", timeout=300000)
            pg.wait_for_function("window.__flarepoint && window.__flarepoint.s", timeout=300000)
            pg.wait_for_timeout(2000)
            print(name, pg.evaluate(STAGE, stage), flush=True)
            try:
                pg.wait_for_function(AIM, arg=side, timeout=90000, polling="raf")
            except Exception:
                print("  no clean shot found, taking what is there", flush=True)
            print("  frame", pg.evaluate(FRAME, [side, float(os.environ.get("LOOKSIDE", "-1" if h > w else "1"))]), flush=True)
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
    text = "4 HEROES  ·  20 ARENAS  ·  1000+ STAGES" if tall else "PICK A HERO  ·  HOLD THE POINT  ·  20 ARENAS  ·  1000+ STAGES"
    band = Image.new("RGBA", (w, int(size * 2.0)), (26, 14, 60, 228))
    d = ImageDraw.Draw(band)
    d.line([(0, 0), (w, 0)], fill=(255, 140, 40, 255), width=max(3, w // 320))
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
            d.line([(0, y), (w, y)], fill=(30, 16, 80, int(255 * k)))
    out = im.convert("RGBA")
    out.alpha_composite(ov)
    return out


def build():
    os.makedirs(OUT, exist_ok=True)
    for name, (w, h, *_rest) in SIZES.items():
        shot = Image.open(os.path.join(SHOTS, f"{name}.png")).convert("RGB").resize((w, h), Image.LANCZOS)
        shot = ImageEnhance.Color(ImageEnhance.Contrast(shot).enhance(1.06)).enhance(1.1)
        tall = h > w
        im = shade_band(shot, 0.3 if tall else 0.36, 0.12 if tall else 0.0, 0.5)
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
