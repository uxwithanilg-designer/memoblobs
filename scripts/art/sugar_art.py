"""Sugarfall store art, made from the game itself. Each scene is a real round played by the game's auto-player
(window.__sugar.bot), then a real burst of specials is set off (showcase) and the frame is frozen mid-blast with the
cast posed; the HUD is hidden and the canvas is captured at full size. The logo is the home screen's own logo,
captured on a transparent background. Then:
   python scripts/art/sugar_art.py capture <base url> <work dir>    -> scenes + logo PNGs (look them over)
   python scripts/art/sugar_art.py build <work dir>                 -> public/games/sugarfall/{cover,card,poster}.webp, og.jpg
<base url> is the dev server (npm run dev) — the art is drawn by the game's code, so any build works."""
import os, sys, time
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
DEST = os.path.join(HERE, "..", "..", "public", "games", "sugarfall")

# n: stage; last: play its last round (the boss); vw, vh: viewport; warm: seconds of real play first
SCENES = {
    "cover": dict(n=30, last=True, vw=1920, vh=1080, warm=6, hero="happy", foe="hurt", blast=7, word="DIVINE!"),
    "card": dict(n=38, last=False, vw=900, vh=1200, warm=6, hero="happy", foe="idle", blast=6, word="SUGAR RUSH!"),
    "poster": dict(n=35, last=True, vw=1000, vh=1500, warm=6, hero="happy", foe="attack", blast=7, word="DELICIOUS!"),
}

HIDE = "nextjs-portal,.sf-hud,.sf-boosts,.sf-keys,.sf-banner,.sf-intro,.sf-toast,.sf-tip,.sf-fail{display:none!important} [aria-label*='ause'],[aria-label*='enu']{display:none!important}"


def open_game(p, base, vw, vh, n):
    ctx = p.new_context(viewport={"width": vw, "height": vh}, device_scale_factor=1)
    ctx.add_init_script("localStorage.setItem('momoblobs-sugar', JSON.stringify({ state: { stage: %d, round: 0, seenHelp: true }, version: 1 }))" % n)
    pg = ctx.new_page()
    pg.goto(base.rstrip("/") + "/play?g=sugarfall", wait_until="domcontentloaded", timeout=400000)
    pg.wait_for_function("() => !!(window.__sugar && document.querySelector('.sf-cta'))", timeout=400000, polling=500)
    time.sleep(2)
    return ctx, pg


def capture(base, work):
    from playwright.sync_api import sync_playwright
    os.makedirs(work, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--mute-audio"])
        # the logo, on nothing
        ctx, pg = open_game(b, base, 1400, 900, 1)
        pg.add_style_tag(content="*{background:transparent!important;box-shadow:none!important} body *{visibility:hidden!important} .sf-logo,.sf-logo *{visibility:visible!important} .sf-logo .b{background:#2a0a2a!important} .sf-logo{padding:24px 40px}")
        time.sleep(0.5)
        pg.locator(".sf-logo").screenshot(path=f"{work}/logo.png", omit_background=True)
        ctx.close()
        for name, s in SCENES.items():
            ctx, pg = open_game(b, base, s["vw"], s["vh"], s["n"])
            pg.evaluate("() => document.querySelector('.sf-cta').click()")
            pg.wait_for_function("() => window.__sugar.mode === 'idle'", timeout=60000, polling=200)
            if s["last"]:
                pg.evaluate("() => { const g = window.__sugar; g.play(g.plan.n, g.plan.rounds - 1); }")
                time.sleep(1.0)
                pg.wait_for_function("() => window.__sugar.mode === 'idle' && window.__sugar.rp && window.__sugar.rp.boss", timeout=60000, polling=200)
            pg.add_style_tag(content=HIDE)
            pg.evaluate("() => { window.__sugar.bot = true; }")
            time.sleep(s["warm"])
            pg.evaluate("() => { window.__sugar.bot = false; }")
            pg.wait_for_function("() => window.__sugar.mode === 'idle'", timeout=30000, polling=100)
            r = pg.evaluate("""(s) => {
              const g = window.__sugar; g.stop();
              g.showcase(s.blast, s.word);
              for (let i = 0; i < 27; i++) g.frame(1 / 60);
              g.poseCast(s.hero, s.foe, 0.5);
              g.frame(1 / 60);
              return { world: g.plan.world.id, label: g.rp.label, n: g.plan.n };
            }""", s)
            time.sleep(0.3)
            pg.locator(".sf-view canvas").screenshot(path=f"{work}/{name}.png")
            print(name, r, flush=True)
            ctx.close()
        b.close()


def logo_img(work, width):
    lg = Image.open(f"{work}/logo.png").convert("RGBA")
    lg = lg.crop(lg.getbbox())
    k = width / lg.width
    return lg.resize((int(lg.width * k), int(lg.height * k)), Image.LANCZOS)


def shade(im, top=0.0, bottom=0.5, left=0.0):
    """darken toward the edges so the logo reads"""
    import numpy as np
    w, h = im.size
    y = np.linspace(0, 1, h)[:, None]; x = np.linspace(0, 1, w)[None, :]
    m = np.maximum(top * np.clip(1 - y / 0.35, 0, 1), bottom * np.clip((y - 0.55) / 0.45, 0, 1))
    if left: m = np.maximum(m, left * np.clip(1 - x / 0.45, 0, 1))
    m = np.broadcast_to(m, (h, w))
    mask = Image.fromarray(np.ascontiguousarray((np.clip(m, 0, 1) * 255).astype("uint8")))
    dark = Image.new("RGB", (w, h), (26, 8, 30))
    return Image.composite(dark, im, mask)


def fit(im, w, h, cx=0.5, cy=0.5):
    k = max(w / im.width, h / im.height)
    r = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    x = int((r.width - w) * cx); y = int((r.height - h) * cy)
    return r.crop((x, y, x + w, y + h))


def build(work):
    os.makedirs(DEST, exist_ok=True)
    src = Image.open(f"{work}/cover.png").convert("RGB")
    cover = shade(fit(src, 1280, 720, cx=0.6), top=0.35, bottom=0.25, left=0.7)
    lg = logo_img(work, 520); cover.paste(lg, (36, 40), lg)
    cover.save(f"{DEST}/cover.webp", quality=82, method=6)
    og = shade(fit(src, 1200, 630, cx=0.6), top=0.35, bottom=0.25, left=0.7)
    lg = logo_img(work, 500); og.paste(lg, (32, 36), lg)
    og.save(f"{DEST}/og.jpg", quality=86)
    card = shade(fit(Image.open(f"{work}/card.png").convert("RGB"), 600, 800, cy=0.62), top=0.7, bottom=0.2)
    lg = logo_img(work, 540); card.paste(lg, ((600 - lg.width) // 2, 24), lg)
    card.save(f"{DEST}/card.webp", quality=82, method=6)
    poster = shade(fit(Image.open(f"{work}/poster.png").convert("RGB"), 1000, 1500, cy=0.55), top=0.7, bottom=0.25)
    lg = logo_img(work, 860); poster.paste(lg, ((1000 - lg.width) // 2, 60), lg)
    poster.save(f"{DEST}/poster.webp", quality=82, method=6)
    print("wrote", DEST)


if __name__ == "__main__":
    if sys.argv[1] == "capture": capture(sys.argv[2], sys.argv[3])
    else: build(sys.argv[2])
