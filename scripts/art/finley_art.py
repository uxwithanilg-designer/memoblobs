"""Finley's Reef Rescue store art, made from the game itself. Each scene is a real room of a real stage: the game's
auto-player (window.__finley) pulls the right pins and the picture is taken mid-action — water pouring onto lava in a
cloud of steam, a shark lunging, pearls tumbling, Finley swimming free — with the camera moved in close, drawn by the
game at full HD. The logo is the title screen's own logo, captured on a transparent background. Then:
   python scripts/art/finley_art.py capture <base url> <work dir>     -> scenes + logo PNGs (look them over)
   python scripts/art/finley_art.py build <work dir>                  -> public/games/finleys-reef-rescue/{cover,card,poster}(-sm).webp, og.jpg
<base url> is the dev server (npm run dev) — the game's art is drawn by its code, so any build works."""
import os, sys, time
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
DEST = os.path.join(HERE, "..", "..", "public", "games", "finleys-reef-rescue")

# n: stage, room: room index, pulls: winning pins to pull first, t: seconds into the next pull's animation,
# cam: camera offset from the room's centre (x, y, distance), look: look offset (x, y)
SCENES = {
    "cover": dict(n=5, room=-1, pulls=0, t=0.62, cam=(-4.6, 0.6, 21.5), look=(-2.8, 3.0), hero=(-5.6, 0.2, 5.5, 0.4, 1.2)),
    "lava": dict(n=3, room=2, pulls=0, t=0.62, cam=(-1.4, 1.6, 18.0), look=(0.4, 0.4), hero=(-6.2, 1.0, 3.0, 0.45, 1.0)),
    "shark": dict(n=33, room=0, pulls=0, t=0.62, cam=(-1.8, 1.6, 18.5), look=(0, 0.5)),
    "pearls": dict(n=8, room=0, pulls=0, t=0.62, cam=(1.2, 2.0, 16.5), look=(0, 0.3), hero=(4.6, 2.6, 4.0, -2.7, 0.85)),
    "boss": dict(n=5, room=-1, pulls=0, t=0.5, cam=(0, 2.0, 24.0), look=(0, 4.6)),
}

POSE = r"""(s) => {
  const g = window.__finley; g.stop();
  const plan = g.constructor && g.plan;
  g.load(s.n, 'intro', 0); const N = g.plan.rooms.length;
  const room = s.room < 0 ? N + s.room : s.room;
  g.load(s.n, 'intro', room); g['go']();
  g.setCine(false);
  const r = g.room;
  for (let k = 0; k < s.pulls; k++) { r.auto(); for (let i = 0; i < 120 && r.busy; i++) g.frameStep(1 / 30); }
  r.auto();
  const steps = Math.round(s.t * 30);
  for (let i = 0; i < steps; i++) g.frameStep(1 / 30);
  g['shakeK'] = 0;
  g['camPos'].set(r.cx + s.cam[0], r.cy + s.cam[1], s.cam[2]);
  g['camLook'].set(r.cx + s.look[0], r.cy + s.look[1], 0);
  if (s.hero) g.showHero(r.cx + s.hero[0], r.cy + s.hero[1], s.hero[2], s.hero[3], s.hero[4]);
  g['mode'] = 'busy';
  g.frameStep(0);
  return { kind: r.kind, rooms: N, sea: g.plan.sea.id, mission: g.plan.mission };
}"""


def capture(base, work, only=None):
    from playwright.sync_api import sync_playwright
    os.makedirs(work, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--use-angle=d3d11"])
        ctx = b.new_context(viewport={"width": 1920, "height": 1080})
        ctx.add_init_script("window.__finleyQ = 'high'; window.__finleyPx = 540; localStorage.setItem('momoblobs-finley', JSON.stringify({ state: { stage: 1, seenHelp: true, cine: true }, version: 1 }))")
        pg = ctx.new_page()
        pg.goto(base.rstrip("/") + "/play?g=finleys-reef-rescue", wait_until="domcontentloaded", timeout=400000)
        pg.wait_for_function("() => !!(window.__finley && document.querySelector('.rf-cta'))", timeout=400000, polling=1000)
        time.sleep(4)
        if not only:
            pg.add_style_tag(content="*{background:transparent!important;box-shadow:none!important} body *{visibility:hidden!important} .rf-logo,.rf-logo *{visibility:visible!important} .rf-logo .c{display:none!important} .rf-logo{padding:30px 40px}")
            time.sleep(0.4)
            pg.locator(".rf-logo").screenshot(path=f"{work}/logo.png", omit_background=True)
            pg.reload(wait_until="domcontentloaded")
            pg.wait_for_function("() => !!(window.__finley && document.querySelector('.rf-cta'))", timeout=400000, polling=1000)
        pg.evaluate("() => document.querySelector('.rf-cta').click()"); time.sleep(1)
        pg.add_style_tag(content="nextjs-portal,.rf-hud,.rf-acts,.rf-tip,.rf-toast,.rf-banner,.rf-intro,.rf-clear,.rf-keys{display:none!important} [aria-label*='ause'],[aria-label*='enu']{display:none!important}")
        for name, s in SCENES.items():
            if only and name not in only: continue
            r = pg.evaluate(POSE, s)
            time.sleep(0.25)
            pg.locator(".rf-view canvas").screenshot(path=f"{work}/{name}.png")
            print(name, r, flush=True)
        b.close()


def logo_img(work, width):
    lg = Image.open(f"{work}/logo.png").convert("RGBA")
    lg = lg.crop(lg.getbbox())
    k = width / lg.width
    return lg.resize((int(lg.width * k), int(lg.height * k)), Image.LANCZOS)


def shade(im, top=0.0, bottom=0.55, left=0.0):
    """darken toward the bottom (and optionally the top and left) so the logo reads"""
    import numpy as np
    w, h = im.size
    y = np.linspace(0, 1, h)[:, None]
    m = np.maximum(top * np.clip(1 - y / 0.35, 0, 1), bottom * np.clip((y - 0.5) / 0.5, 0, 1))
    if left:
        x = np.linspace(0, 1, w)[None, :]
        m = np.maximum(m, left * np.clip(1 - x / 0.55, 0, 1))
    m = np.broadcast_to(m, (h, w))
    mask = Image.fromarray((m * 255).astype("uint8"))
    return Image.composite(Image.new("RGB", (w, h), (2, 16, 30)), im, mask)


def fit(im, w, h, cx=0.5, cy=0.5):
    k = max(w / im.width, h / im.height)
    r = im.resize((round(im.width * k), round(im.height * k)), Image.NEAREST if k >= 1.5 else Image.LANCZOS)
    x = int((r.width - w) * cx); y = int((r.height - h) * cy)
    return r.crop((x, y, x + w, y + h))


def build(work):
    os.makedirs(DEST, exist_ok=True)
    cover_src = Image.open(f"{work}/cover.png").convert("RGB")
    cover = shade(fit(cover_src, 1280, 720), bottom=0.4, left=0.6)
    lg = logo_img(work, 540); cover.paste(lg, (34, 36), lg)
    cover.save(f"{DEST}/cover.webp", quality=84, method=6)
    og = shade(fit(cover_src, 1200, 630), bottom=0.4, left=0.6)
    lg = logo_img(work, 500); og.paste(lg, (30, 32), lg)
    og.save(f"{DEST}/og.jpg", quality=86)
    card = shade(fit(Image.open(f"{work}/lava.png").convert("RGB"), 600, 800, cx=0.5), top=0.7, bottom=0.45)
    lg = logo_img(work, 520); card.paste(lg, ((600 - lg.width) // 2, 24), lg)
    card.save(f"{DEST}/card.webp", quality=84, method=6)
    top = fit(Image.open(f"{work}/shark.png").convert("RGB"), 1000, 760)
    bot = fit(Image.open(f"{work}/boss.png").convert("RGB"), 1000, 740)
    poster = Image.new("RGB", (1000, 1500))
    poster.paste(top, (0, 0)); poster.paste(bot, (0, 760))
    import numpy as np
    yy = np.arange(1500)[:, None]
    band = np.clip(1 - np.abs(yy - 760) / 120, 0, 1) * 0.92
    mask = Image.fromarray((np.broadcast_to(band, (1500, 1000)) * 255).astype("uint8"))
    poster = Image.composite(Image.new("RGB", (1000, 1500), (2, 16, 30)), poster, mask)
    poster = shade(poster, top=0.45, bottom=0.35)
    lg = logo_img(work, 820); poster.paste(lg, ((1000 - lg.width) // 2, 760 - lg.height // 2), lg)
    poster.save(f"{DEST}/poster.webp", quality=84, method=6)
    # the small sizes the site uses for cards and lists
    for big, small, size in (("cover", "cover-sm", (640, 360)), ("poster", "poster-sm", (640, 960))):
        Image.open(f"{DEST}/{big}.webp").resize(size, Image.LANCZOS).save(f"{DEST}/{small}.webp", quality=80)
    print("wrote", DEST)


if __name__ == "__main__":
    if sys.argv[1] == "capture": capture(sys.argv[2], sys.argv[3], set(sys.argv[4].split(",")) if len(sys.argv) > 4 else None)
    else: build(sys.argv[2])
