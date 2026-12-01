"""Getaway Gunner key art, made from the real game: stages moments in several worlds (headless Chrome, muted, the dev
server on PORT, default 3000) into scripts/art/out/getaway — the gunner firing back down a golden canyon at the gang,
low side shots of the truck with bikes and a monster truck on its tail and a wreck going up behind, the War Rig boss
looming over the truck, and the neon city, the frost pass and the coast — plus the pixel logo from the home screen,
then lays them out like the site's other covers into public/games/getaway-gunner/: cover.webp (1280x720), card.webp
(600x800), poster.webp (1000x1500), og.jpg (1200x630).

usage: PORT=3000 python scripts/art/getaway_art.py [capture] [build]      (ONLY=side,boss to capture some)
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "getaway-gunner")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "getaway")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PORT = os.environ.get("PORT", "3000")
URL = f"http://localhost:{PORT}/play?g=getaway-gunner"
READY = "() => window.__gg && document.querySelector('.gg-cta')"
PRESENT = "() => new Promise((r) => requestAnimationFrame(() => { window.__gg.frame(1 / 240); requestAnimationFrame(() => requestAnimationFrame(() => r(true))); }))"
# (name, stage, viewport, kind)
SCENES = [
    ("fight", 2, (1280, 720), "fight"), ("side", 13, (1280, 720), "side"), ("boss", 5, (1280, 720), "boss"),
    ("neon", 181, (1280, 720), "fight"), ("frost", 121, (1280, 720), "side"), ("coast", 241, (1280, 720), "fight"),
    ("tall", 13, (720, 1280), "side"), ("sideL", 13, (1280, 720), "sideL"),
]
HIDE = "(() => { const s = document.createElement('style'); s.textContent = 'body * { visibility: hidden !important; } .gg-host, .gg-host > canvas:first-child { visibility: visible !important; } nextjs-portal { display: none !important; }'; document.head.appendChild(s); })()"
SHOOT = """async ([n, kind, tall]) => {
  const g = window.__gg;
  g.stop();
  g.load(n, 'intro'); g.skipIntro();
  g.killCam = false; g.autoFire = false; g.photoCam = null;
  const frames = (k) => { for (let i = 0; i < k; i++) g.frame(1 / 60); };
  g['spawnT'] = 999; g['airT'] = 999; g['specialT'] = 999; g['cine'] = null;
  g.enemies.length = 0;
  frames(100);
  g.enemies.length = 0; g['projs'].length = 0; g.fx.clear();
  const T = g.truck; T.x = T.xT = 1.6; T.laneT = 999; T.hp = T.maxHp;
  const put = (k, x, z, o = {}) => { const e = g.spawn(k, { x, z, ...o }); e.slotX = x; e.slotZ = z; e.slotT = 999; e.vz = 0; e.vx = 0; e.ramCd = 999; e.x = x; e.z = z; e.shootCd = 99; for (const r of e.riders) r.shootCd = 99; return e; };
  const aim = (e) => { const p = g.ndcOf(e.x, e.y + e.def.hull.c[1] + 0.2, e.z); if (p) g.setAimNdc(p[0], p[1]); };
  let info = {};
  if (kind === 'fight') {
    const a = put('dirtbike', -2.4, -7), b = put('buggy', 3.2, -12), c = put('muscle', -4.8, -17), d = put('monster', 0.6, -26), f = put('chopper', 5.6, -9);
    const air = put(g.plan.foes.includes('snowmobile') ? 'drone' : 'gyro', -3, -18); air.y = 9;
    put('pickup', -1.5, -36);
    frames(20); aim(b); g.setFire(true); frames(10);
    g.explode(c, 'hull'); frames(9);
    g.setFire(true); frames(4); g.setFire(false);
    info = { world: g.plan.world };
  } else if (kind === 'side' || kind === 'sideL') {
    put('dirtbike', -3.6, -2.5); put('chopper', 5.4, -6); put('buggy', -0.8, -10.5); put('monster', 3.6, -17);
    const boom = put('muscle', -5, -24); put('dirtbike', 1.5, -30);
    frames(20); g.explode(boom, 'hull'); frames(12);
    g.photoCam = tall ? [T.x + 6.2, 3.4, 4.2, T.x - 1.4, 1.4, -9] : kind === 'sideL' ? [T.x - 9.4, 2.1, 3.2, T.x + 0.6, 1.6, -8.5] : [T.x + 8.6, 1.9, 2.8, T.x - 1.6, 1.7, -8];
    frames(2);
    info = { world: g.plan.world };
  } else if (kind === 'boss') {
    const B = g.plan.boss;
    const boss = put(B.kind, 0.5, -17, { boss: B }); g['cine'] = null;
    put('dirtbike', -4.5, -6); put('chopper', 5.2, -8);
    frames(20); aim(boss); g.setFire(true); frames(8);
    const i = boss.def.parts.findIndex((p) => p.weak && p.hp > 0); if (i >= 0) g['knockOff'](boss, i);
    frames(8); g.setFire(false);
    g.photoCam = [T.x + 2.6, 1.9, -4.2, 0.3, 3.2, -17];
    frames(2);
    info = { boss: B.name };
  }
  return info;
}"""


def ready(pg):
    pg.wait_for_function(READY, timeout=240000)


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", args=["--mute-audio", "--autoplay-policy=no-user-gesture-required"])
        only = os.environ.get("ONLY")
        if not only or "logo" in only:
            pg = b.new_page(viewport={"width": 1000, "height": 700}, device_scale_factor=2)
            pg.goto(URL, wait_until="domcontentloaded", timeout=240000)
            ready(pg)
            pg.wait_for_timeout(3000)
            pg.add_style_tag(content="* { background: #00ff00 !important; } body * { visibility: hidden !important; } .gg-logo, .gg-logo * { visibility: visible !important; } nextjs-portal { display: none !important; } .gg-logo { filter: none !important; } .gg-logo span { animation: none !important; }")
            pg.wait_for_timeout(400)
            pg.locator(".gg-logo").screenshot(path=os.path.join(SHOTS, "logo.png"))
            pg.close()
        for name, stage, (w, h), kind in SCENES:
            if only and name not in only.split(","): continue
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1.5)
            pg.goto(URL, wait_until="domcontentloaded", timeout=240000)
            ready(pg)
            pg.locator(".gg-cta").first.click()
            pg.wait_for_timeout(800)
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
    return Image.blend(bg, Image.new("RGB", (w, h), (18, 10, 28)), dark)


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
            if g > 140 and g > r * 1.4 and g > b * 1.4: px[x, y] = (0, 0, 0, 0)
            elif g > r and g > b and g - max(r, b) > 30: px[x, y] = (r, max(r, b), b, 160)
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


def build():
    os.makedirs(OUT, exist_ok=True)
    fight, side, boss, neon, frost, coast, tall, sideL = (shot(n) for n in ("fight", "side", "boss", "neon", "frost", "coast", "tall", "sideL"))
    AMBER, CYAN = (255, 182, 39), (74, 240, 255)

    # cover 1280x720: the side shot full-bleed; the logo and pills on the left over a dark fade
    W, H = 1280, 720
    img = cover_fit(sideL, W, H).convert("RGBA")
    fade = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    g = ImageDraw.Draw(fade)
    for i in range(int(W * 0.55)): g.line([(i, 0), (i, H)], fill=(16, 8, 26, int(215 * (1 - i / (W * 0.55)))))
    img.alpha_composite(fade)
    lg = logo(500); img.alpha_composite(lg, (44, 110))
    pill(img, 56, 130 + lg.height + 24, "3D PIXEL CAR CHASE SHOOTER", 28, AMBER, (40, 12, 0))
    pill(img, 56, 130 + lg.height + 84, "23 GUNS · 10 BOMBS · 1200+ RUNS", 28, CYAN, (6, 30, 44))
    img.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=80)

    # og 1200x630
    W, H = 1200, 630
    img = backdrop(neon, W, H, 0.42).convert("RGBA")
    c2 = card_of(boss, 470, 265, -6, rim=CYAN); img.alpha_composite(c2, (660, 310))
    c1 = card_of(fight, 560, 315, 4); img.alpha_composite(c1, (590, 24))
    lg = logo(500); img.alpha_composite(lg, (40, 96))
    pill(img, 52, 116 + lg.height + 20, "3D PIXEL CAR CHASE SHOOTER", 26, AMBER, (40, 12, 0))
    pill(img, 52, 116 + lg.height + 76, "BLAST THE GANG · HOLD THE ROAD", 24, CYAN, (6, 30, 44))
    img.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=86)

    # card 600x800: the logo on top, two gameplay cards below
    W, H = 600, 800
    img = backdrop(coast, W, H, 0.38).convert("RGBA")
    lg = logo(500); img.alpha_composite(lg, ((W - lg.width) // 2, 34))
    pill(img, W // 2, 44 + lg.height + 14, "RIDE SHOTGUN · BLAST THE GANG", 22, AMBER, (40, 12, 0), center=True)
    c1 = card_of(fight, 470, 265, -5); img.alpha_composite(c1, (20, 330))
    c2 = card_of(boss, 470, 265, 6, rim=CYAN); img.alpha_composite(c2, (96, 530))
    img.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=80)

    # poster 1000x1500: the tall side shot, the logo above, a strip of worlds below
    W, H = 1000, 1500
    img = cover_fit(tall, W, H).convert("RGBA")
    top = Image.new("RGBA", (W, 560), (0, 0, 0, 0))
    g = ImageDraw.Draw(top)
    for i in range(560): g.line([(0, i), (W, i)], fill=(16, 8, 26, int(215 * (1 - i / 560))))
    img.alpha_composite(top, (0, 0))
    bot = Image.new("RGBA", (W, 560), (0, 0, 0, 0))
    g = ImageDraw.Draw(bot)
    for i in range(560): g.line([(0, i), (W, i)], fill=(16, 8, 26, int(225 * (i / 560))))
    img.alpha_composite(bot, (0, H - 560))
    lg = logo(800); img.alpha_composite(lg, ((W - lg.width) // 2, 70))
    pill(img, W // 2, 90 + lg.height + 20, "RIDE SHOTGUN · HOLD THE ROAD", 32, AMBER, (40, 12, 0), center=True)
    for i, s in enumerate((neon, frost, coast)):
        cc = card_of(s, 280, 175, (-5, 0, 5)[i], border=8, radius=16, rim=(AMBER, CYAN, AMBER)[i])
        img.alpha_composite(cc, (30 + i * 315, H - 330))
    img.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=80)
    print("art written to", OUT)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
