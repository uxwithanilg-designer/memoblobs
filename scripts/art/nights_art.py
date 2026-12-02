"""Emberwood Nights key art, made from the real game: stages moments in several worlds (headless Chrome, muted, the
dev server on PORT, default 3000) into scripts/art/out/stand — the hero firing into a pack of zombies coming down
Maple Lane at golden hour with a grenade going off, the horde closing in on Neon Downtown at night, a boss towering
over the hero, the frost outpost and the carnival — plus the pixel logo from the home screen, then lays them out like
the site's other covers into public/games/emberwood-nights/: cover.webp (1280x720), card.webp (600x800),
poster.webp (1000x1500), og.jpg (1200x630).

usage: PORT=3000 python scripts/art/nights_art.py [capture] [build]      (ONLY=fight,boss to capture some)
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "emberwood-nights")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "nights")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PORT = os.environ.get("PORT", "3000")
URL = f"http://localhost:{PORT}/play?g=emberwood-nights"
READY = "() => window.__nights && document.querySelector('.lbs-play:not([disabled])')"
PRESENT = "() => new Promise((r) => requestAnimationFrame(() => { window.__nights.frame(1 / 240); requestAnimationFrame(() => requestAnimationFrame(() => r(true))); }))"
# (name, stage, viewport, kind, hero)
SCENES = [
    ("fight", 3, (1280, 720), "fight", "jax"), ("neon", 52, (1280, 720), "horde", "nova"), ("boss", 10, (1280, 720), "boss", "bruno"),
    ("frost", 303, (1280, 720), "fight", "luna"), ("fair", 151, (1280, 720), "horde", "rosa"), ("tall", 52, (720, 1280), "horde", "nova"),
    ("side", 3, (1280, 720), "side", "jax"),
]
HIDE = "(() => { const s = document.createElement('style'); s.textContent = 'body * { visibility: hidden !important; } .lbs-host, .lbs-host > canvas:first-child { visibility: visible !important; } nextjs-portal { display: none !important; }'; document.head.appendChild(s); })()"
SHOOT = """async ([n, kind, tall]) => {
  const g = window.__nights;
  g.stop(); g.setCine(false);
  g.load(n, 'intro'); g.skipIntro(); g.frame(1 / 30);
  g.bot = false; g.autoFire = false; g.photoCam = null;
  const frames = (k) => { for (let i = 0; i < k; i++) g.frame(1 / 60); };
  const freeze = () => { g['phaseGap'] = 0; g['breakT'] = 9999; g['toSpawn'] = 0; g['spawnT'] = 9999; g['surgeT'] = 9999; g['eliteT'] = 9999; };
  freeze(); frames(20);
  for (const z of g.horde.list) { z.alive = false; z.dead = false; }
  g.horde.alive = 0; g.fx.clear();
  const H = g.hero; H.x = 0; H.z = 10; H.inv = 9999; g.yaw = Math.PI; g.pitch = 0.04;
  const night = kind !== 'side';
  g['nightTo'] = night ? 1 : 0; g.night = night ? 1 : 0; g.arena.setNight(g.night); g.camp.reset(95, 100);
  for (const t of g.forest.trees) if (t.alive && Math.abs(t.x - H.x) < 9 && t.z > H.z - 24 && t.z < H.z + 7) { t.alive = false; t.fall = 1; t.gone = 1; if (t.box) { g.arena.removeBox(t.box); t.box = null; } }
  const put = (t, x, z, elite) => { const q = g['spawnOne'](t, H.x + x, H.z + z, false, !!elite); if (q) q.yaw = Math.atan2(-x, -z); return q; };
  let info = { world: g.plan.world };
  if (kind === 'fight' || kind === 'horde' || kind === 'side') {
    const pack = [['walker', -2, -7], ['runner', 1.6, -9], ['walker', 3.4, -6], ['brute', -4.6, -12], ['walker', 0.4, -12], ['crawler', -1.2, -5], ['spitter', 5.2, -11], ['walker', -6, -8],
      ['runner', 2.2, -15], ['walker', -3, -16], ['walker', 4.4, -17], ['boomer', 0, -19], ['walker', -5.5, -20], ['walker', 6.5, -14], ['armored', -1.5, -22], ['walker', 3, -23]];
    if (kind === 'horde') for (let i = 0; i < 10; i++) pack.push(['walker', (i % 5 - 2) * 2.6, -26 - Math.floor(i / 5) * 3]);
    for (const [t, x, z] of pack) { freeze(); put(t, x, z, t === 'brute' && kind === 'horde'); }
    freeze(); frames(36);
    const truck = g.garage.spawnRaider('rtruck', 0, -36, 0, 1, 1);
    if (truck && kind !== 'side') { truck.x = H.x + 6.5; truck.z = H.z - 13; truck.yaw = -2.2; truck.speed = 0; truck.state = 'circle'; }
    g.setFire(true); frames(16);
    if (truck && kind !== 'side') g.garage.hurt(truck, 1e9, g['vctx']);
    g['explode'](H.x - 3.6, 0.6, H.z - 15, 4.6, 120, 'frag', true);
    frames(7); g.setFire(true); frames(3);
    g.photoCam = kind === 'side' ? [H.x - 7.6, 1.5, H.z - 6.5, H.x + 1.5, 1.7, H.z - 9.5] : tall ? [H.x + 2.0, 2.3, H.z + 5.4, H.x - 1.0, 1.9, H.z - 11] : [H.x + 2.9, 1.75, H.z + 4.6, H.x - 1.2, 1.7, H.z - 9];
    frames(2);
  } else if (kind === 'boss') {
    g['startPhase'](g.plan.phases.length - 1, 0, 0); g['cine'] = null; freeze();
    const b = g.horde.boss; b.move = 'walk'; b.t = 0; b.cd = 99; b.summonT = 99; b.x = H.x + 1.2; b.z = H.z - 12; b.yaw = Math.PI * 0;
    for (const [t, x, z] of [['walker', -3.5, -6], ['runner', 3.5, -7], ['walker', -6, -10], ['walker', 5.5, -11]]) put(t, x, z);
    freeze(); frames(24); b.x = H.x + 1.2; b.z = H.z - 12; b.yaw = Math.atan2(H.x - b.x, H.z - b.z);
    g.setFire(true); frames(14); g.setFire(false);
    g.photoCam = [H.x + 2.6, 1.3, H.z + 4.2, H.x + 0.4, 4.4, H.z - 12];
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
            pg.add_style_tag(content="* { background: #00ff00 !important; } body * { visibility: hidden !important; } .lbs-logo, .lbs-logo * { visibility: visible !important; } nextjs-portal { display: none !important; } .lbs-logo { filter: none !important; } .lbs-logo span { animation: none !important; }")
            pg.wait_for_timeout(400)
            pg.locator(".lbs-logo").screenshot(path=os.path.join(SHOTS, "logo.png"))
            pg.close()
        for name, stage, (w, h), kind, hero in SCENES:
            if only and name not in only.split(","): continue
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1.5)
            pg.add_init_script("localStorage.setItem('momoblobs-nights', JSON.stringify({ state: { stage: %d, hero: '%s', heroes: ['jax','mira','bruno','zed','kai','pip','luna','rosa','ozzy','nova'], guns: ['blaster','rattler','boomstick','ranger','twins','hammer'], loadout: ['hammer','boomstick'], seenHelp: true, cine: false }, version: 1 }))" % (stage, hero))
            pg.goto(URL, wait_until="domcontentloaded", timeout=300000)
            ready(pg)
            pg.evaluate("() => document.querySelector('.lbs-play').click()")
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
    return Image.blend(bg, Image.new("RGB", (w, h), (10, 8, 26)), dark)


def rounded(im, r):
    m = Image.new("L", im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, im.width - 1, im.height - 1), r, fill=255)
    out = im.convert("RGBA"); out.putalpha(m)
    return out


def card_of(im, w, h, angle, border=10, radius=22, rim=(255, 176, 58)):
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
            m = max(r, b)
            if g > m + 40: px[x, y] = (0, 0, 0, 0)          # the green screen and its fringes
            elif g > m: px[x, y] = (r, m, b, a)               # take the green spill off the edges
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
    for i in range(int(W * k)): g.line([(i, 0), (i, H)], fill=(8, 6, 22, int(a * (1 - i / (W * k)))))
    img.alpha_composite(fade)


def build():
    os.makedirs(OUT, exist_ok=True)
    fight, neon, boss, frost, fair, tall, side = (shot(n) for n in ("fight", "neon", "boss", "frost", "fair", "tall", "side"))
    LIME, VIOLET = (255, 176, 58), (90, 106, 232)

    # cover 1280x720: the fight full-bleed; the logo and pills on the left over a dark fade
    W, H = 1280, 720
    img = cover_fit(fight, W, H, fx=0.75).convert("RGBA")
    fade_left(img, W, H)
    lg = logo(520); img.alpha_composite(lg, (44, 120))
    pill(img, 56, 140 + lg.height + 24, "3D PIXEL FOREST SURVIVAL", 28, LIME, (40, 16, 2))
    pill(img, 56, 140 + lg.height + 84, "KEEP THE FIRE · SURVIVE THE NIGHT", 26, VIOLET, (255, 255, 255))
    img.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=80)

    # og 1200x630
    W, H = 1200, 630
    img = backdrop(neon, W, H, 0.42).convert("RGBA")
    c2 = card_of(boss, 470, 265, -6, rim=VIOLET); img.alpha_composite(c2, (660, 310))
    c1 = card_of(fight, 560, 315, 4); img.alpha_composite(c1, (590, 24))
    lg = logo(500); img.alpha_composite(lg, (40, 100))
    pill(img, 52, 120 + lg.height + 20, "3D PIXEL FOREST SURVIVAL", 26, LIME, (40, 16, 2))
    pill(img, 52, 120 + lg.height + 76, "CHOP · RIDE · SURVIVE THE NIGHT", 23, VIOLET, (255, 255, 255))
    img.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=86)

    # card 600x800: the logo on top, two gameplay cards below
    W, H = 600, 800
    img = backdrop(neon, W, H, 0.38).convert("RGBA")
    lg = logo(500); img.alpha_composite(lg, ((W - lg.width) // 2, 40))
    pill(img, W // 2, 50 + lg.height + 14, "SURVIVE THE NIGHT", 24, LIME, (40, 16, 2), center=True)
    c1 = card_of(fight, 470, 265, -5); img.alpha_composite(c1, (20, 330))
    c2 = card_of(boss, 470, 265, 6, rim=VIOLET); img.alpha_composite(c2, (96, 530))
    img.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=80)

    # poster 1000x1500: the tall shot, the logo above, a strip of worlds below
    W, H = 1000, 1500
    img = cover_fit(tall, W, H).convert("RGBA")
    top = Image.new("RGBA", (W, 560), (0, 0, 0, 0))
    g = ImageDraw.Draw(top)
    for i in range(560): g.line([(0, i), (W, i)], fill=(8, 6, 22, int(215 * (1 - i / 560))))
    img.alpha_composite(top, (0, 0))
    bot = Image.new("RGBA", (W, 560), (0, 0, 0, 0))
    g = ImageDraw.Draw(bot)
    for i in range(560): g.line([(0, i), (W, i)], fill=(8, 6, 22, int(225 * (i / 560))))
    img.alpha_composite(bot, (0, H - 560))
    lg = logo(820); img.alpha_composite(lg, ((W - lg.width) // 2, 70))
    pill(img, W // 2, 90 + lg.height + 20, "KEEP THE FIRE BURNING", 32, LIME, (40, 16, 2), center=True)
    for i, s in enumerate((frost, fair, side)):
        cc = card_of(s, 280, 175, (-5, 0, 5)[i], border=8, radius=16, rim=(LIME, VIOLET, LIME)[i])
        img.alpha_composite(cc, (30 + i * 315, H - 330))
    img.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=80)
    # the small sizes the site uses for cards and lists
    for big, small, size in (("cover", "cover-sm", (640, 360)), ("poster", "poster-sm", (640, 960))):
        Image.open(os.path.join(OUT, f"{big}.webp")).resize(size, Image.LANCZOS).save(os.path.join(OUT, f"{small}.webp"), quality=80)
    print("art written to", OUT)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
