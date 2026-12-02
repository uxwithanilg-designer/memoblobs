"""Cubeland Commando key art, made from the real game: stages moments in several regions (headless Chrome, muted, the
dev server on PORT, default 3000) into scripts/art/out/commando — the commando firing into a pack of mobs coming out of
a Rift portal in Greenhollow Meadows with dynamite going off and the Rift glowing in the sky, the same fight seen down
the sights in first person, a boss towering over the commando, the Frostpeak snowfield and Blossom Valley — plus the
block logo from the home screen, then lays them out like the site's other covers into public/games/cubeland-commando/:
cover.webp (1280x720), card.webp (600x800), poster.webp (1000x1500), og.jpg (1200x630).

usage: PORT=3000 python scripts/art/commando_art.py [capture] [build]      (ONLY=fight,boss to capture some)
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "cubeland-commando")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "commando")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PORT = os.environ.get("PORT", "3000")
URL = f"http://localhost:{PORT}/play?g=cubeland-commando"
READY = "() => window.__commando && document.querySelector('.cc-play:not([disabled])')"
PRESENT = "() => new Promise((r) => requestAnimationFrame(() => { window.__commando.frame(1 / 240); requestAnimationFrame(() => requestAnimationFrame(() => r(true))); }))"
# (name, stage, viewport, kind, hero, loadout)
SCENES = [
    ("fight", 1, (1280, 720), "fight", "rook", "cobble"), ("fps", 1, (1280, 720), "fps", "rook", "cobble"), ("boss", 10, (1280, 720), "boss", "brick", "drum"),
    ("frost", 203, (1280, 720), "fight", "sol", "drum"), ("blossom", 352, (1280, 720), "fight", "kit", "blockbuster"), ("tall", 1, (720, 1280), "fight", "rook", "cobble"),
    ("crystal", 603, (1280, 720), "fight", "echo", "crystal"),
]
HIDE = "(() => { const s = document.createElement('style'); s.textContent = 'body * { visibility: hidden !important; } .cc-host, .cc-host > canvas:first-child { visibility: visible !important; } nextjs-portal { display: none !important; }'; document.head.appendChild(s); })()"
SHOOT = """async ([n, kind, tall]) => {
  const g = window.__commando;
  g.stop(); g.setCine(false);
  g.load(n, 'intro'); g.skipIntro(); g.frame(1 / 30);
  g.bot = false; g.autoFire = false; g.photoCam = null; g.thirdPerson = false;
  const frames = (k) => { for (let i = 0; i < k; i++) g.frame(1 / 60); };
  const freeze = () => { g['phaseGap'] = 0; g['breakT'] = 9999; g['toSpawn'] = 0; g['spawnT'] = 9999; g['surgeT'] = 9999; g['champT'] = 9999; };
  freeze(); frames(20);
  g.legion.clear(); g.fx.clear();
  const H = g.hero; H.x = 0; H.z = 6; H.inv = 9999; g.yaw = Math.PI; g.pitch = 0.02;
  const put = (t, x, z, champ) => { const q = g['spawnOne'](t, H.x + x, H.z + z, false, !!champ); if (q) { q.yaw = Math.atan2(-x, -z); if (q.def.fly) q.y = 3.2; } return q; };
  let info = { world: g.plan.world };
  if (kind === 'fight' || kind === 'fps') {
    const pack = [['moss', -2, -7], ['skitter', 1.6, -8], ['moss', 3.4, -6], ['crag', -4.6, -12], ['bone', 0.4, -12], ['gloop', -1.2, -9.5], ['boomcap', 5.2, -11], ['moss', -6, -8],
      ['ember', 2.2, -13], ['shell', -3, -15], ['moss', 4.4, -16], ['hexer', 0, -18], ['moss', -5.5, -19], ['bone', 6.5, -14], ['blink', -1.5, -21], ['moss', 3, -22]];
    for (const [t, x, z] of pack) { freeze(); put(t, x, z, t === 'crag'); }
    g.field.addBlight(H.x - 4, H.z - 16, 7, 1); g.field.addBlight(H.x + 4, H.z - 12, 4, 0.8);
    freeze(); frames(30);
    g.setFire(true); frames(14);
    g['explode'](H.x - 3.4, 0.6, H.z - 14, 4.6, 120, 'dynamite', '#FF5A3A');
    frames(7); g.setFire(true); frames(3);
    if (kind === 'fight') g.photoCam = tall ? [H.x + 1.8, 2.2, H.z + 4.4, H.x - 1.0, 2.2, H.z - 11] : [H.x + 2.7, 1.7, H.z + 4.0, H.x - 1.2, 1.9, H.z - 9];
    frames(2);
  } else if (kind === 'boss') {
    g['startPhase'](g.plan.phases.length - 1, 0, 0); g['cine'] = null; freeze();
    const b = g.legion.boss; b.move = 'walk'; b.t = 0; b.cd = 99; b.summonT = 99; b.x = H.x + 1.2; b.z = H.z - 12;
    for (const [t, x, z] of [['moss', -3.5, -6], ['skitter', 3.5, -7], ['moss', -6, -10], ['bone', 5.5, -11]]) put(t, x, z);
    freeze(); frames(24); b.x = H.x + 1.2; b.z = H.z - 12; b.yaw = Math.atan2(H.x - b.x, H.z - b.z);
    g.setFire(true); frames(14); g.setFire(false);
    g.photoCam = [H.x + 2.6, 1.3, H.z + 4.2, H.x + 0.4, 5.2, H.z - 12];
    frames(2);
    info = { boss: b.name };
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
            pg.add_style_tag(content="* { background: #00ff00 !important; } body * { visibility: hidden !important; } .cc-logo, .cc-logo * { visibility: visible !important; } nextjs-portal { display: none !important; } .cc-logo { filter: none !important; } .cc-logo span { animation: none !important; }")
            pg.wait_for_timeout(400)
            pg.locator(".cc-logo").screenshot(path=os.path.join(SHOTS, "logo.png"))
            pg.close()
        for name, stage, (w, h), kind, hero, gun in SCENES:
            if only and name not in only.split(","): continue
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1.5)
            pg.add_init_script("localStorage.setItem('momoblobs-commando', JSON.stringify({ state: { stage: %d, hero: '%s', heroes: ['rook','ivy','brick','bolt','kit','mara','sol','ember','pixel','echo'], guns: ['pebble','buzz','blockbuster','cobble','twins','longshot','drum','pumpkin','crystal'], loadout: ['%s','pebble'], seenHelp: true, cine: false }, version: 1 }))" % (stage, hero, gun))
            pg.goto(URL, wait_until="domcontentloaded", timeout=300000)
            ready(pg)
            pg.evaluate("() => document.querySelector('.cc-play').click()")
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
    return Image.blend(bg, Image.new("RGB", (w, h), (6, 14, 10)), dark)


def blocky(im, r):
    """notched pixel corners, like the game's block panels"""
    m = Image.new("L", im.size, 255)
    d = ImageDraw.Draw(m)
    for (x, y) in ((0, 0), (im.width - r, 0), (0, im.height - r), (im.width - r, im.height - r)): d.rectangle((x, y, x + r - 1, y + r - 1), fill=0)
    out = im.convert("RGBA"); out.putalpha(m)
    return out


def card_of(im, w, h, angle, border=10, rim=(124, 232, 74), top=(93, 187, 63)):
    c = cover_fit(im, w, h)
    frame = Image.new("RGB", (w + border * 2, h + border * 2), rim)
    ImageDraw.Draw(frame).rectangle((0, 0, w + border * 2, border + 4), fill=top)
    frame.paste(c, (border, border + 4))
    frame = blocky(frame, border)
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
    d.rectangle((x0, y + 5, x0 + w + pad * 2, y + size * 1.55 + 5), fill=(0, 0, 0))
    d.rectangle((x0, y, x0 + w + pad * 2, y + size * 1.55), fill=bg)
    d.rectangle((x0, y, x0 + w + pad * 2, y + 4), fill=tuple(min(255, int(v * 1.25 + 20)) for v in bg))
    d.text((x0 + pad, y + size * 0.22), text, font=f, fill=fg)
    return x0 + w + pad * 2


def fade_left(img, W, H, k=0.55, a=215):
    fade = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    g = ImageDraw.Draw(fade)
    for i in range(int(W * k)): g.line([(i, 0), (i, H)], fill=(4, 12, 8, int(a * (1 - i / (W * k)))))
    img.alpha_composite(fade)


def build():
    os.makedirs(OUT, exist_ok=True)
    fight, fps, boss, frost, blossom, tall, crystal = (shot(n) for n in ("fight", "fps", "boss", "frost", "blossom", "tall", "crystal"))
    GOLD, GRASS, AMETHYST = (255, 182, 39), (93, 187, 63), (160, 90, 240)

    # cover 1280x720: the fight full-bleed; the logo and pills on the left over a dark fade
    W, H = 1280, 720
    img = cover_fit(fight, W, H, fx=0.75).convert("RGBA")
    fade_left(img, W, H)
    lg = logo(500); img.alpha_composite(lg, (46, 110))
    pill(img, 56, 130 + lg.height + 24, "3D PIXEL FIRST-PERSON SHOOTER", 28, GOLD, (26, 18, 4))
    pill(img, 56, 130 + lg.height + 84, "10 COMMANDOS · 16 GUNS · 1,000 STAGES", 26, AMETHYST, (255, 255, 255))
    img.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=80)

    # og 1200x630
    W, H = 1200, 630
    img = backdrop(fight, W, H, 0.4).convert("RGBA")
    c2 = card_of(boss, 470, 265, -6, rim=AMETHYST, top=(200, 120, 255)); img.alpha_composite(c2, (660, 310))
    c1 = card_of(fps, 560, 315, 4); img.alpha_composite(c1, (590, 24))
    lg = logo(480); img.alpha_composite(lg, (40, 96))
    pill(img, 52, 116 + lg.height + 20, "3D PIXEL FPS", 26, GOLD, (26, 18, 4))
    pill(img, 52, 116 + lg.height + 76, "SAVE YOUR BLOCK WORLD", 23, AMETHYST, (255, 255, 255))
    img.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=86)

    # card 600x800: the logo on top, two gameplay cards below
    W, H = 600, 800
    img = backdrop(fight, W, H, 0.38).convert("RGBA")
    lg = logo(500); img.alpha_composite(lg, ((W - lg.width) // 2, 40))
    pill(img, W // 2, 50 + lg.height + 14, "SAVE YOUR BLOCK WORLD", 24, GOLD, (26, 18, 4), center=True)
    c1 = card_of(fps, 470, 265, -5); img.alpha_composite(c1, (20, 330))
    c2 = card_of(boss, 470, 265, 6, rim=AMETHYST, top=(200, 120, 255)); img.alpha_composite(c2, (96, 530))
    img.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=80)

    # poster 1000x1500: the tall shot, the logo above, a strip of regions below
    W, H = 1000, 1500
    img = cover_fit(tall, W, H).convert("RGBA")
    top = Image.new("RGBA", (W, 560), (0, 0, 0, 0))
    g = ImageDraw.Draw(top)
    for i in range(560): g.line([(0, i), (W, i)], fill=(4, 12, 8, int(215 * (1 - i / 560))))
    img.alpha_composite(top, (0, 0))
    bot = Image.new("RGBA", (W, 560), (0, 0, 0, 0))
    g = ImageDraw.Draw(bot)
    for i in range(560): g.line([(0, i), (W, i)], fill=(4, 12, 8, int(225 * (i / 560))))
    img.alpha_composite(bot, (0, H - 560))
    lg = logo(800); img.alpha_composite(lg, ((W - lg.width) // 2, 70))
    pill(img, W // 2, 90 + lg.height + 20, "LOCK AND LOAD · SAVE THE BLOCKS", 32, GOLD, (26, 18, 4), center=True)
    for i, s in enumerate((frost, blossom, crystal)):
        cc = card_of(s, 280, 175, (-5, 0, 5)[i], border=8, rim=(GRASS, AMETHYST, GRASS)[i])
        img.alpha_composite(cc, (30 + i * 315, H - 330))
    img.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=80)
    print("art written to", OUT)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
