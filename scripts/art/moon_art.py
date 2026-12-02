"""Moonblade Ninja store art, made from the game itself. Each scene is played for real by the game's auto-player
(window.__moon) and then posed in the engine — the ninja mid-air with a blade smear, the foe or boss in its strike,
the cinematic camera zoomed in — and drawn by the game at full HD. The logo is the title screen's own logo, captured on
a transparent background. Then:
   python scripts/art/moon_art.py capture <base url> <work dir>     -> scenes + logo PNGs (look them over)
   python scripts/art/moon_art.py build <work dir>                  -> public/games/moonblade-ninja/{cover,card,poster}.webp, og.jpg
<base url> is the dev server (npm run dev) — the game's art is drawn by its code, so any build works."""
import os, sys, time
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
DEST = os.path.join(HERE, "..", "..", "public", "games", "moonblade-ninja")

# n: stage; boss: fight in the boss arena; warm: seconds of real play first; then the pose
SCENES = {
    "cover": dict(n=15, boss=True, warm=7, hero_dx=-66, hero_dy=44, zoom=1.42, cam_dy=-62, anim="air", foe_anim="slash1"),
    "bamboo": dict(n=3, boss=False, warm=9, hero_dx=0, hero_dy=64, zoom=1.3, cam_dy=-40, cam_dx=-40, anim="air", foe_anim="windup"),
    "neon": dict(n=26, boss=False, warm=11, hero_dx=0, hero_dy=40, zoom=1.35, cam_dy=-50, cam_dx=10, anim="slash1", foe_anim="strike"),
    "frost": dict(n=25, boss=True, warm=7, hero_dx=-60, hero_dy=30, zoom=1.38, cam_dy=-60, anim="slash3", foe_anim="slash2"),
}

POSE = r"""(s) => {
  const g = window.__moon; g.stop();
  g.load(s.n, 'intro', null); g.skipIntro(); g.setCine(true); g.bot = true; g.botAssist = true; g.immortal = true;
  if (s.boss) { const a = g.level.arenas.find((a) => a.kind === 'boss'); g.x = a.x0 + 60; g.y = a.floor; }
  for (let i = 0; i < 30 * s.warm; i++) g.frame(1 / 30);
  for (let i = 0; i < 300 && !(s.boss ? g.boss && g.boss.open && g.boss.st !== 'intro' : g.foes.some((f) => f.alive && f.active && Math.abs(f.x - g.x) < 120 && !f.def.fly)); i++) g.frame(1 / 30);
  g.bot = false;
  // the target: the boss, or the nearest foe on the ground
  let tx, ty, tgt = null;
  if (s.boss && g.boss) { tgt = g.boss; tx = g.boss.x; ty = g.boss.floor; g.boss.anim = s.foe_anim; g.boss.t = 0.16; g.boss.at = 0.2; g.boss.flash = 0; g.boss.marks.length = 0; g.boss.beamOn = 0; g.boss.beamWarn = 0; g.boss.face = -1; }
  else { let bd = 1e9; for (const f of g.foes) if (f.alive && f.active && !f.def.fly && Math.abs(f.x - g.x) < bd) { bd = Math.abs(f.x - g.x); tgt = f; } if (tgt) { tx = tgt.x; ty = tgt.y; tgt.anim = s.foe_anim; tgt.at = 0.3; tgt.flash = 0; tgt.face = -1; tgt.st = 'wind'; } else { tx = g.x + 60; ty = g.y; } }
  g.x = tx + (s.hero_dx || -44); g.y = ty - s.hero_dy; g.vx = 120; g.vy = -60; g.face = 1; g.ground = false; g.inv = 0;
  g['anim'] = s.anim; g['atkKind'] = s.anim === 'air' ? 'air' : s.anim; g['atkT'] = (s.anim === 'slash3' ? 0.36 : 0.27) * 0.42; g['at'] = (s.anim === 'slash3' ? 0.36 : 0.26) * 0.55; g['hurtT'] = 0; g['dashT'] = 0;
  for (const p of g['scarf']) { p.x = p.px = g.x - 4; p.y = p.py = g.y - 20; }
  for (let k = 0; k < 40; k++) g['updateScarf'](1 / 60);
  for (const p of g['parts']) p.on = false;
  g['spark'](g.x + 26, g.y - 18, 10, g.hero.look.blade || '#ffffff');
  g['camX'] = (g.x + tx) / 2 + (s.cam_dx || 0); g['camY'] = ty + (s.cam_dy || -50); g['zoom'] = g['zoomTo'] = s.zoom; g['bars'] = g['barsTo'] = 0; g['shakeK'] = 0; g['flashW'] = 0; g['flashR'] = 0;
  g['arena'] = null;
  g['draw']();
  return { x: Math.round(g.x), tx: Math.round(tx), world: g.plan.world.id };
}"""


def capture(base, work):
    from playwright.sync_api import sync_playwright
    os.makedirs(work, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio"])
        pg = b.new_page(viewport={"width": 1920, "height": 1080})
        pg.goto(base.rstrip("/") + "/play?g=moonblade-ninja", wait_until="domcontentloaded", timeout=400000)
        pg.wait_for_function("() => !!(window.__moon && document.querySelector('.mn-cta'))", timeout=400000, polling=1000)
        time.sleep(4)
        # the logo, on nothing
        pg.add_style_tag(content="*:not(.moon){background:transparent!important;box-shadow:none!important} body *{visibility:hidden!important} .mn-logo,.mn-logo *{visibility:visible!important} .mn-logo{padding:30px 40px}")
        time.sleep(0.4)
        pg.locator(".mn-logo").screenshot(path=f"{work}/logo.png", omit_background=True)
        pg.reload(wait_until="domcontentloaded")
        pg.wait_for_function("() => !!(window.__moon && document.querySelector('.mn-cta'))", timeout=400000, polling=1000)
        pg.evaluate("() => document.querySelector('.mn-cta').click()"); time.sleep(1)
        pg.add_style_tag(content="nextjs-portal,.mn-hud,.mn-tip,.mn-toast,.mn-banner,.mn-intro,.mn-clear,.mn-keys,.mn-pad{display:none!important} [aria-label*='ause'],[aria-label*='enu']{display:none!important}")
        for name, s in SCENES.items():
            r = pg.evaluate(POSE, s)
            time.sleep(0.25)
            pg.locator(".mn-view canvas").screenshot(path=f"{work}/{name}.png")
            print(name, r, flush=True)
        b.close()


def logo_img(work, width):
    lg = Image.open(f"{work}/logo.png").convert("RGBA")
    bbox = lg.getbbox(); lg = lg.crop(bbox)
    k = width / lg.width
    return lg.resize((int(lg.width * k), int(lg.height * k)), Image.LANCZOS)


def shade(im, top=0.0, bottom=0.55, left=0.0):
    """darken toward the bottom (and optionally the top and left) so the logo reads"""
    w, h = im.size
    g = Image.new("L", (1, 256))
    for y in range(256):
        t = y / 255
        g.putpixel((0, y), int(255 * max(top * (1 - t / 0.35) if t < 0.35 else 0, bottom * max(0, (t - 0.5) / 0.5))))
    mask = g.resize((w, h))
    if left:
        gl = Image.new("L", (256, 1))
        for x in range(256): gl.putpixel((x, 0), int(255 * left * max(0, 1 - x / 140)))
        mask = Image.fromarray(__import__("numpy").maximum(__import__("numpy").array(mask), __import__("numpy").array(gl.resize((w, h)))))
    dark = Image.new("RGB", (w, h), (5, 4, 12))
    return Image.composite(dark, im, mask)


def fit(im, w, h, cx=0.5, cy=0.5):
    k = max(w / im.width, h / im.height)
    r = im.resize((round(im.width * k), round(im.height * k)), Image.NEAREST if k >= 1.5 else Image.LANCZOS)
    x = int((r.width - w) * cx); y = int((r.height - h) * cy)
    return r.crop((x, y, x + w, y + h))


def build(work):
    os.makedirs(DEST, exist_ok=True)
    cover_src = Image.open(f"{work}/cover.png").convert("RGB")
    # cover 1280x720: the oni duel, logo top-left
    cover = shade(fit(cover_src, 1280, 720), top=0.0, bottom=0.45, left=0.55)
    lg = logo_img(work, 560); cover.paste(lg, (34, 40), lg)
    cover.save(f"{DEST}/cover.webp", quality=82, method=6)
    # og 1200x630
    og = shade(fit(cover_src, 1200, 630), bottom=0.45, left=0.55)
    lg = logo_img(work, 520); og.paste(lg, (30, 36), lg)
    og.save(f"{DEST}/og.jpg", quality=86)
    # card 600x800: the bamboo grove leap under the moon, logo on top
    card = shade(fit(Image.open(f"{work}/bamboo.png").convert("RGB"), 600, 800, cx=0.52), top=0.65, bottom=0.5)
    lg = logo_img(work, 520); card.paste(lg, ((600 - lg.width) // 2, 26), lg)
    card.save(f"{DEST}/card.webp", quality=82, method=6)
    # poster 1000x1500: neon rooftops above, the frost general below, logo between
    top = fit(Image.open(f"{work}/neon.png").convert("RGB"), 1000, 760, cx=0.5)
    bot = fit(Image.open(f"{work}/frost.png").convert("RGB"), 1000, 740, cx=0.45)
    poster = Image.new("RGB", (1000, 1500))
    poster.paste(top, (0, 0)); poster.paste(bot, (0, 760))
    band = Image.new("L", (1000, 1500), 0)
    for y in range(640, 880):
        a = int(255 * (1 - abs(y - 760) / 120) * 0.92)
        for x in range(0, 1000, 1000): pass
        band.paste(a, (0, y, 1000, y + 1))
    poster = Image.composite(Image.new("RGB", (1000, 1500), (5, 4, 12)), poster, band)
    poster = shade(poster, top=0.5, bottom=0.35)
    lg = logo_img(work, 820); poster.paste(lg, ((1000 - lg.width) // 2, 760 - lg.height // 2), lg)
    poster.save(f"{DEST}/poster.webp", quality=82, method=6)
    print("wrote", DEST)


if __name__ == "__main__":
    if sys.argv[1] == "capture": capture(sys.argv[2], sys.argv[3])
    else: build(sys.argv[2])
