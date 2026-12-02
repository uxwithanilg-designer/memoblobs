"""Cubecake Merge store art, made from the game itself. Each scene is a real stage in a real shop: the game's
auto-player (window.__cubecake) plays it for a few seconds, more candies are set out on the tray (a staged showcase of
the tiers) and the picture is taken just after a merge — crumbs flying, a new candy squashing into place, customers
waiting with their orders — with the camera moved in, drawn by the game at full HD. The logo is the title screen's own
logo, captured on a transparent background.
   python scripts/art/cubecake_art.py capture <base url> <work dir>     -> scenes + logo PNGs (look them over)
   python scripts/art/cubecake_art.py build <work dir>                  -> public/games/cubecake-merge/{cover,card,poster}(-sm).webp, og.jpg
<base url> is the dev server (npm run dev) — the game's art is drawn by its code, so any build works."""
import os, sys, time
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
DEST = os.path.join(HERE, "..", "..", "public", "games", "cubecake-merge")

# n: stage, warm: seconds of auto-play first, pose: (zoom toward the tray, lower the camera, slide sideways), w/h: picture size
SCENES = {
    "cover": dict(n=10, warm=8, pose=(0.1, 0.5, -0.4), w=1920, h=1080),
    "card": dict(n=22, warm=8, pose=(0.06, 0.2, 0), w=1080, h=1440),
    "top": dict(n=33, warm=8, pose=(0.12, 0.6, 0.5), w=1920, h=1440),
    "boss": dict(n=45, warm=8, pose=(0.1, 0.5, -0.6), w=1920, h=1440),
}

POSE = r"""async (s) => {
  const g = window.__cubecake;
  g.stop(); g.setCine(false);
  await g.play(s.n);
  g.skipIntro(); g.frameStep(1 / 30);
  g.bot = true; g.warm(s.warm);
  g.setInsets(0, 0, 0, 0); g.setInsets = () => undefined;
  g.showcase(0.45, 11); g.warm(0.6);
  // stop just after a merge: crumbs in the air
  for (let i = 0; i < 400; i++) { g.warm(1 / 30); if (g['parts'].count > 30 && g['combo'] > 0) break; }
  g.bot = false; g.warm(0.12);
  g.pose(s.pose[0], s.pose[1], s.pose[2]);
  g.frameStep(0);
  const b = g.board;
  return { stage: g.plan.n, shop: g.plan.shop.name, concept: g.plan.concept, top: b.maxTier, mode: g.mode };
}"""


def capture(base, work, only=None):
    from playwright.sync_api import sync_playwright
    os.makedirs(work, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--use-angle=d3d11"])
        for name, s in SCENES.items():
            if only and name not in only: continue
            ctx = b.new_context(viewport={"width": s["w"], "height": s["h"]})
            ctx.add_init_script("window.__cubeQ = 'high'; window.__cubePx = %d; localStorage.setItem('momoblobs-cubecake', JSON.stringify({ state: { stage: 1, seenHelp: true, cine: true }, version: 1 }))" % (s["h"] // 2))
            pg = ctx.new_page()
            pg.goto(base.rstrip("/") + "/play?g=cubecake-merge", wait_until="domcontentloaded", timeout=400000)
            pg.wait_for_function("() => !!(window.__cubecake && document.querySelector('.cc-cta'))", timeout=400000, polling=1000)
            time.sleep(3)
            if name == "cover" and not only:
                pg.add_style_tag(content="*{background:transparent!important;box-shadow:none!important} body *{visibility:hidden!important} .cc-logo,.cc-logo *{visibility:visible!important} .cc-logo .c{display:none!important} .cc-logo{padding:30px 40px;margin:0!important}")
                time.sleep(0.5)
                pg.locator(".cc-logo").screenshot(path=f"{work}/logo.png", omit_background=True)
                pg.reload(wait_until="domcontentloaded")
                pg.wait_for_function("() => !!(window.__cubecake && document.querySelector('.cc-cta'))", timeout=400000, polling=1000)
                time.sleep(2)
            pg.evaluate("() => document.querySelector('.cc-cta').click()"); time.sleep(1)
            pg.add_style_tag(content="nextjs-portal,.cc-hud,.cc-bar,.cc-tip,.cc-toast,.cc-banner,.cc-intro,.cc-fail,.cc-keys,.cc-bubbles{display:none!important} [aria-label*='ause'],[aria-label*='enu']{display:none!important}")
            time.sleep(0.3)
            r = pg.evaluate(POSE, s)
            time.sleep(0.3)
            pg.locator(".cc-view canvas").screenshot(path=f"{work}/{name}.png")
            print(name, r, flush=True)
            ctx.close()
        b.close()


def logo_img(work, width):
    lg = Image.open(f"{work}/logo.png").convert("RGBA")
    lg = lg.crop(lg.getbbox())
    k = width / lg.width
    return lg.resize((int(lg.width * k), int(lg.height * k)), Image.LANCZOS)


def shade(im, top=0.0, bottom=0.55, left=0.0, right=0.0):
    """darken toward the bottom (and optionally the top, left or right) so the logo reads"""
    import numpy as np
    w, h = im.size
    y = np.linspace(0, 1, h)[:, None]
    m = np.maximum(top * np.clip(1 - y / 0.35, 0, 1), bottom * np.clip((y - 0.5) / 0.5, 0, 1))
    if left:
        x = np.linspace(0, 1, w)[None, :]
        m = np.maximum(m, left * np.clip(1 - x / 0.55, 0, 1))
    if right:
        x = np.linspace(0, 1, w)[None, :]
        m = np.maximum(m, right * np.clip((x - 0.45) / 0.55, 0, 1) * np.clip(1 - y / 0.6, 0, 1))
    m = np.broadcast_to(m, (h, w))
    mask = Image.fromarray((m * 255).astype("uint8"))
    return Image.composite(Image.new("RGB", (w, h), (42, 14, 40)), im, mask)


def fit(im, w, h, cx=0.5, cy=0.5):
    k = max(w / im.width, h / im.height)
    r = im.resize((round(im.width * k), round(im.height * k)), Image.NEAREST if k >= 1.5 else Image.LANCZOS)
    x = int((r.width - w) * cx); y = int((r.height - h) * cy)
    return r.crop((x, y, x + w, y + h))


def build(work):
    import numpy as np
    os.makedirs(DEST, exist_ok=True)
    cover_src = Image.open(f"{work}/cover.png").convert("RGB")
    cover = shade(fit(cover_src, 1280, 720), bottom=0.25, right=0.6)
    lg = logo_img(work, 430); cover.paste(lg, (1280 - lg.width - 36, 30), lg)
    cover.save(f"{DEST}/cover.webp", quality=84, method=6)
    og = shade(fit(cover_src, 1200, 630), bottom=0.25, right=0.6)
    lg = logo_img(work, 400); og.paste(lg, (1200 - lg.width - 32, 28), lg)
    og.save(f"{DEST}/og.jpg", quality=86)
    card = shade(fit(Image.open(f"{work}/card.png").convert("RGB"), 600, 800, cy=0.6), top=0.65, bottom=0.3)
    lg = logo_img(work, 440); card.paste(lg, ((600 - lg.width) // 2, 22), lg)
    card.save(f"{DEST}/card.webp", quality=84, method=6)
    top = fit(Image.open(f"{work}/top.png").convert("RGB"), 1000, 760)
    bot = fit(Image.open(f"{work}/boss.png").convert("RGB"), 1000, 740)
    poster = Image.new("RGB", (1000, 1500))
    poster.paste(top, (0, 0)); poster.paste(bot, (0, 760))
    yy = np.arange(1500)[:, None]
    band = np.clip(1 - np.abs(yy - 760) / 120, 0, 1) * 0.92
    mask = Image.fromarray((np.broadcast_to(band, (1500, 1000)) * 255).astype("uint8"))
    poster = Image.composite(Image.new("RGB", (1000, 1500), (42, 14, 40)), poster, mask)
    poster = shade(poster, top=0.4, bottom=0.3)
    lg = logo_img(work, 700); poster.paste(lg, ((1000 - lg.width) // 2, 760 - lg.height // 2), lg)
    poster.save(f"{DEST}/poster.webp", quality=84, method=6)
    for big, small, size in (("cover", "cover-sm", (640, 360)), ("poster", "poster-sm", (640, 960))):
        Image.open(f"{DEST}/{big}.webp").resize(size, Image.LANCZOS).save(f"{DEST}/{small}.webp", quality=80)
    print("wrote", DEST)


if __name__ == "__main__":
    if sys.argv[1] == "capture": capture(sys.argv[2], sys.argv[3], set(sys.argv[4].split(",")) if len(sys.argv) > 4 else None)
    else: build(sys.argv[2])
