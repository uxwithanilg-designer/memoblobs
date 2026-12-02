"""Throttle Isles key art, made from the real game: stages moments in several worlds (headless Chrome, muted, the dev
server on PORT, default 3000) into scripts/art/out/isles — a rider mid-backflip over a gap between the Meadow Isles at
golden hour, the boss dragon flying alongside the road, a jump through Neon Overdrive at night, Candy Clouds and the
Lava Forge — plus the pixel logo from the home screen, then lays them out like the site's other covers into
public/games/throttle-isles/: cover.webp (1280x720), card.webp (600x800), poster.webp (1000x1500), og.jpg (1200x630).

usage: PORT=3000 python scripts/art/isles_art.py [capture] [build]      (ONLY=air,boss to capture some)
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "throttle-isles")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "isles")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PORT = os.environ.get("PORT", "3000")
URL = f"http://localhost:{PORT}/play?g=throttle-isles"
READY = "() => window.__isles && document.querySelector('.ti-play:not([disabled])')"
PRESENT = "() => new Promise((r) => requestAnimationFrame(() => { window.__isles.frame(1 / 240); requestAnimationFrame(() => requestAnimationFrame(() => r(true))); }))"
# (name, stage, viewport, kind, rider, bike)
SCENES = [
    ("air", 3, (1280, 720), "air", "dash", "dirt"), ("boss", 10, (1280, 720), "boss", "blaze", "rally"), ("neon", 153, (1280, 720), "air", "volt", "sport"),
    ("candy", 253, (1280, 720), "ride", "kiko", "scooter"), ("lava", 203, (1280, 720), "air", "zip", "moto"), ("tall", 3, (720, 1280), "air", "dash", "dirt"),
    ("frost", 103, (1280, 720), "ride", "frost", "enduro"),
]
HIDE = "(() => { const s = document.createElement('style'); s.textContent = 'body * { visibility: hidden !important; } .ti-host, .ti-host > canvas:first-child { visibility: visible !important; } nextjs-portal { display: none !important; }'; document.head.appendChild(s); })()"
SHOOT = """async ([n, kind, tall]) => {
  const g = window.__isles;
  g.stop(); g.setCine(false);
  g.load(n, 'intro'); g.skipIntro(); g.frame(1 / 30);
  g.bot = true; g.photoCam = null;
  const frames = (k) => { for (let i = 0; i < k; i++) g.frame(1 / 30); };
  const B = g.b, T = g.track;
  const cam = (back, side, up, ahead, lookUp) => {
    const P = g['bikePos'], yaw = T.heading(B.s), fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
    return [P.x - fx * back + rx * side, P.y + up, P.z - fz * back + rz * side, P.x + fx * ahead, P.y + lookUp, P.z + fz * ahead];
  };
  let info = { world: g.plan.world };
  if (kind === 'air') {
    frames(90);
    for (let i = 0; i < 30 * 240; i++) { g.frame(1 / 30); if (B.air && B.predAir > 1.0 && B.airT > B.predAir * 0.42 && B.y - T.heightAt(B.s) > 1.6) break; }
    B.flip = 0.95; B.styleK = 1; B.style = 1; B.spin = 0; g['botPitch'] = 0;
    g.frame(1 / 240);
    g.photoCam = tall ? cam(3.6, 3.4, 1.3, 1.4, 0.7) : cam(2.6, 5.4, 0.9, 2.2, 1.0);
    g.frame(1 / 240);
    info = { world: g.plan.world, air: B.airT.toFixed(2), h: (B.y - T.heightAt(B.s)).toFixed(1) };
  } else if (kind === 'boss') {
    const bi = g.plan.sections.findIndex((s) => s.kind === 'boss');
    B.s = T.secStart[bi] + 10; B.y = T.heightAt(B.s); B.x = 0; B.air = false; g['startSection'](bi); g['seekPointers'](); g['cine'] = null;
    frames(30 * 7);
    const Bo = g['boss'];
    Bo.side = 1; Bo.sideT = 99; frames(30 * 2.5);
    const P = g['bikePos'], yaw = T.heading(B.s), fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
    g.photoCam = [P.x - fx * 6.5 - rx * 2.2, P.y + 1.6, P.z - fz * 6.5 - rz * 2.2, (P.x + Bo.wx) / 2 + fx * 4, (P.y + Bo.wy) / 2 + 0.5, (P.z + Bo.wz) / 2 + fz * 4];
    g.frame(1 / 240);
    info = { boss: Bo.name, mode: Bo.mode };
  } else {
    frames(30 * 14);
    g.photoCam = cam(5.0, -1.8, 2.0, 9, 0.6);
    g.frame(1 / 240);
  }
  return info;
}"""


def ready(pg):
    pg.wait_for_function(READY, timeout=300000)


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", args=["--mute-audio", "--autoplay-policy=no-user-gesture-required", "--ignore-gpu-blocklist", "--use-angle=d3d11"])
        only = os.environ.get("ONLY")
        if not only or "logo" in only:
            pg = b.new_page(viewport={"width": 1000, "height": 700}, device_scale_factor=2)
            pg.goto(URL, wait_until="domcontentloaded", timeout=300000)
            ready(pg)
            pg.wait_for_timeout(3000)
            pg.add_style_tag(content="* { background: #00ff00 !important; } body * { visibility: hidden !important; } .ti-logo, .ti-logo * { visibility: visible !important; } nextjs-portal { display: none !important; } .ti-logo { filter: none !important; } .ti-logo span { animation: none !important; }")
            pg.wait_for_timeout(400)
            pg.locator(".ti-logo").screenshot(path=os.path.join(SHOTS, "logo.png"))
            pg.close()
        for name, stage, (w, h), kind, rider, bike in SCENES:
            if only and name not in only.split(","): continue
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1.5)
            pg.add_init_script("localStorage.setItem('momoblobs-isles', JSON.stringify({ state: { stage: %d, rider: '%s', bike: '%s', riders: ['dash','kiko','rocco','zip','luna','blaze','frost','volt','ranger','ace'], bikes: ['dirt','scooter','enduro','moto','chopper','trials','cafe','rally','sport','hover'], seenHelp: true, cine: false }, version: 1 }))" % (stage, rider, bike))
            pg.goto(URL, wait_until="domcontentloaded", timeout=300000)
            ready(pg)
            pg.evaluate("() => document.querySelector('.ti-play').click()")
            pg.wait_for_timeout(2500)
            pg.evaluate(HIDE)
            pg.wait_for_timeout(800)
            for attempt in range(6):
                info = pg.evaluate(SHOOT, [stage, kind, h > w])
                pg.evaluate(PRESENT)
                pg.wait_for_timeout(250)
                path = os.path.join(SHOTS, f"{name}.png")
                pg.screenshot(path=path, timeout=60000)
                lo, hi = Image.open(path).convert("L").getextrema()
                if hi - lo > 40: break
                print("blank frame, again", name, flush=True)
            print("shot", name, info, flush=True)
            pg.close()
        b.close()


# ---------------------------------------------------------------- layout
def shot(name): return Image.open(os.path.join(SHOTS, f"{name}.png")).convert("RGB")


def cover_fit(im, w, h, fy=0.5, fx=0.5):
    s = max(w / im.width, h / im.height)
    im = im.resize((int(im.width * s + 0.5), int(im.height * s + 0.5)), Image.LANCZOS)
    x, y = int((im.width - w) * fx), int((im.height - h) * fy)
    return im.crop((x, y, x + w, y + h))


def backdrop(im, w, h, dark=0.45):
    bg = cover_fit(im, w, h).filter(ImageFilter.GaussianBlur(12))
    return Image.blend(bg, Image.new("RGB", (w, h), (6, 16, 34)), dark)


def rounded(im, r):
    m = Image.new("L", im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, im.width - 1, im.height - 1), r, fill=255)
    out = im.convert("RGBA"); out.putalpha(m)
    return out


def card_of(im, w, h, angle, border=10, radius=22, rim=(255, 182, 39)):
    c = cover_fit(im, w, h)
    frame = Image.new("RGB", (w + border * 2, h + border * 2), rim)
    frame.paste(c, (border, border))
    frame = rounded(frame, radius + border)
    rot = frame.rotate(angle, resample=Image.BICUBIC, expand=True)
    sh = Image.new("RGBA", (rot.width + 60, rot.height + 60), (0, 0, 0, 0))
    a = rot.split()[3].point(lambda v: v * 0.55)
    sh.paste(Image.new("RGBA", rot.size, (0, 0, 0, 255)), (40, 46), a)
    sh = sh.filter(ImageFilter.GaussianBlur(16))
    sh.alpha_composite(rot, (20, 16))
    return sh


def keyed(path):
    im = Image.open(path).convert("RGBA")
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if g > 200 and r < 60 and b < 60: px[x, y] = (0, 0, 0, 0)
    return im


def logo(width):
    im = keyed(os.path.join(SHOTS, "logo.png"))
    bb = im.getbbox()
    if bb: im = im.crop(bb)
    h = int(im.height * width / im.width)
    return im.resize((width, h), Image.NEAREST if width >= im.width else Image.LANCZOS)


def pill(img, x, y, text, size, bg, fg=(255, 255, 255), center=False):
    d = ImageDraw.Draw(img)
    f = ImageFont.truetype(FONT, size)
    w = d.textlength(text, font=f)
    pad = size * 0.7
    x0 = x - (w + pad * 2) / 2 if center else x
    d.rounded_rectangle((x0, y + 4, x0 + w + pad * 2, y + size * 1.55 + 4), radius=int(size * 0.3), fill=(0, 0, 0))
    d.rounded_rectangle((x0, y, x0 + w + pad * 2, y + size * 1.55), radius=int(size * 0.3), fill=bg)
    d.text((x0 + pad, y + size * 0.22), text, font=f, fill=fg)
    return x0 + w + pad * 2


def fade_left(img, W, H, k=0.55, a=215):
    fade = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    g = ImageDraw.Draw(fade)
    for i in range(int(W * k)): g.line([(i, 0), (i, H)], fill=(4, 12, 30, int(a * (1 - i / (W * k)))))
    img.alpha_composite(fade)


def build():
    os.makedirs(OUT, exist_ok=True)
    air, boss, neon, candy, lava, tall, frost = (shot(n) for n in ("air", "boss", "neon", "candy", "lava", "tall", "frost"))
    GOLD, SKY = (255, 182, 39), (58, 200, 255)

    # cover 1280x720: the jump full-bleed; the logo and pills on the left over a dark fade
    W, H = 1280, 720
    img = cover_fit(air, W, H, fx=0.7).convert("RGBA")
    fade_left(img, W, H)
    lg = logo(500); img.alpha_composite(lg, (52, 110))
    pill(img, 60, 130 + lg.height + 26, "3D PIXEL MOTORCYCLE STUNTS", 28, GOLD, (40, 18, 0))
    pill(img, 60, 130 + lg.height + 86, "10 RIDERS · 10 BIKES · 1,000 STAGES", 26, SKY, (4, 22, 40))
    img.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=80)

    # og 1200x630
    W, H = 1200, 630
    img = backdrop(neon, W, H, 0.42).convert("RGBA")
    c2 = card_of(boss, 470, 265, -6, rim=SKY); img.alpha_composite(c2, (660, 310))
    c1 = card_of(air, 560, 315, 4); img.alpha_composite(c1, (590, 24))
    lg = logo(480); img.alpha_composite(lg, (44, 96))
    pill(img, 56, 116 + lg.height + 22, "3D PIXEL MOTORCYCLE STUNTS", 26, GOLD, (40, 18, 0))
    pill(img, 56, 116 + lg.height + 78, "FLIP · SPIN · DON’T LOOK DOWN", 23, SKY, (4, 22, 40))
    img.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=86)

    # card 600x800: the logo on top, two gameplay cards below
    W, H = 600, 800
    img = backdrop(candy, W, H, 0.38).convert("RGBA")
    lg = logo(470); img.alpha_composite(lg, ((W - lg.width) // 2, 40))
    pill(img, W // 2, 50 + lg.height + 16, "FLIP OVER THE SKY ISLANDS", 24, GOLD, (40, 18, 0), center=True)
    c1 = card_of(air, 470, 265, -5); img.alpha_composite(c1, (20, 330))
    c2 = card_of(boss, 470, 265, 6, rim=SKY); img.alpha_composite(c2, (96, 530))
    img.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=80)

    # poster 1000x1500: the tall shot, the logo above, a strip of worlds below
    W, H = 1000, 1500
    img = cover_fit(tall, W, H).convert("RGBA")
    top = Image.new("RGBA", (W, 560), (0, 0, 0, 0))
    g = ImageDraw.Draw(top)
    for i in range(560): g.line([(0, i), (W, i)], fill=(4, 12, 30, int(215 * (1 - i / 560))))
    img.alpha_composite(top, (0, 0))
    bot = Image.new("RGBA", (W, 560), (0, 0, 0, 0))
    g = ImageDraw.Draw(bot)
    for i in range(560): g.line([(0, i), (W, i)], fill=(4, 12, 30, int(225 * (i / 560))))
    img.alpha_composite(bot, (0, H - 560))
    lg = logo(780); img.alpha_composite(lg, ((W - lg.width) // 2, 70))
    pill(img, W // 2, 90 + lg.height + 22, "FULL THROTTLE · DON’T LOOK DOWN", 32, GOLD, (40, 18, 0), center=True)
    for i, s in enumerate((lava, frost, neon)):
        cc = card_of(s, 280, 175, (-5, 0, 5)[i], border=8, radius=16, rim=(GOLD, SKY, GOLD)[i])
        img.alpha_composite(cc, (30 + i * 315, H - 330))
    img.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=80)
    print("art written to", OUT)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
