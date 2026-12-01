"""Wobble Wheels key art, made from the real game: captures the home-screen title (on a transparent background) and
gameplay frames from a few worlds while the game's own driving bot plays (HUD hidden; headless Chrome, muted) into
scripts/art/out/wobble, then lays them out into the card (600x800), cover (1280x720), poster (1000x1500) and og.jpg
(1200x630).

usage: PORT=3001 python scripts/art/wobble_art.py [capture] [build]
  build picks the frames named in PICK (look at scripts/art/out/wobble/*.png after a capture)
"""
import os
import sys

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "wobble-wheels")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "wobble")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
# market index -> a rich stage there
WORLDS = {"meadow": (0, 30), "desert": (1, 30), "candy": (3, 30), "city": (5, 30), "lava": (8, 30), "rainbow": (19, 30)}
SAVE = "{state:{stage:1,stars:{},best:{},totalStars:0,bank:0,owned:['cherry'],skin:'cherry',seenHelp:true,tips:[]},version:1}"
HIDE_HUD = """(() => { const s = document.createElement('style'); s.id = 'arthide';
  s.textContent = '.wbl-root .pointer-events-none, .wbl-root button, .wbl-pop { visibility: hidden !important } nextjs-portal { display: none !important }'; document.head.appendChild(s); })()"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    port = os.environ.get("PORT", "3001")
    url = f"http://localhost:{port}/play?g=wobble-wheels"
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--mute-audio", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        # the title, from the real home screen, on a transparent background
        pg = b.new_page(viewport={"width": 1100, "height": 760}, device_scale_factor=2)
        pg.goto(url, wait_until="domcontentloaded", timeout=180000)
        pg.wait_for_function("() => !!window.__wobble", timeout=180000)
        pg.wait_for_selector(".wbl-title", timeout=60000)
        pg.wait_for_timeout(5000)
        pg.evaluate("""(() => { const t = document.querySelector('.wbl-title'); t.style.filter = 'none'; t.style.height = 'auto'; t.style.padding = '40px 30px';
          t.querySelectorAll('*').forEach(e => { e.style.animationPlayState = 'paused'; });
          document.querySelectorAll('.wbl-nothing').forEach(e => e.style.display = 'none');
          for (let e = t.parentElement; e; e = e.parentElement) { e.style.background = 'transparent'; e.style.backgroundImage = 'none'; }
          document.documentElement.style.background = 'transparent'; document.body.style.background = 'transparent';
          document.querySelectorAll('.wbl-root *').forEach(e => { if (!e.contains(t) && !t.contains(e) && e !== t) e.style.visibility = 'hidden'; }); })()""")
        pg.wait_for_timeout(400)
        if os.environ.get("ART_TAGS", "wt") == "wt": pg.locator(".wbl-title").first.screenshot(path=os.path.join(SHOTS, "title.png"), omit_background=True)
        print("shot title", flush=True)
        pg.close()
        # gameplay, wide and tall
        for tag, vp in [tv for tv in (("w", {"width": 1280, "height": 720}), ("t", {"width": 600, "height": 900})) if tv[0] in os.environ.get("ART_TAGS", "wt")]:
            pg = b.new_page(viewport=vp, device_scale_factor=1.5 if tag == "t" else 1.25)
            pg.set_default_timeout(120000)
            pg.goto(url, wait_until="domcontentloaded", timeout=180000)
            pg.wait_for_function("() => !!window.__wobble", timeout=180000)
            pg.evaluate(f"localStorage.setItem('momoblobs-wobblewheels', JSON.stringify({SAVE}))")
            pg.reload(); pg.wait_for_function("() => !!window.__wobble", timeout=180000)
            pg.wait_for_timeout(1500)
            for name, (wi, at) in WORLDS.items():
                st = wi * 50 + at
                pg.evaluate(f"window.__wobble.start({st})")
                pg.wait_for_function(f"() => window.__wobble.def()?.stage === {st} && window.__wobble.phase() === 'ready'", timeout=120000)
                pg.wait_for_timeout(800)
                pg.evaluate("(() => { const h = window.__wobble; h.go(); h.bot(true); })()")
                pg.evaluate(HIDE_HUD)
                pg.wait_for_timeout(4500)
                for k in range(5):
                    pg.screenshot(path=os.path.join(SHOTS, f"{name}-{tag}{k}.png"))
                    pg.wait_for_timeout(1100)
                pg.evaluate("document.getElementById('arthide')?.remove()")
                print("shot", name, tag, flush=True)
            pg.close()
        b.close()


def trim(im):
    box = im.getchannel("A").point(lambda v: 255 if v > 140 else 0).getbbox()
    return im.crop(box) if box else im


def font(size):
    return ImageFont.truetype(FONT, size)


def vivid(im, sat=1.2, con=1.06):
    rgb = ImageEnhance.Contrast(ImageEnhance.Color(im.convert("RGB")).enhance(sat)).enhance(con)
    if im.mode == "RGBA":
        rgb = rgb.convert("RGBA"); rgb.putalpha(im.getchannel("A"))
    return rgb


def title_img(width):
    im = trim(Image.open(os.path.join(SHOTS, "title.png")).convert("RGBA"))
    s = width / im.width
    return im.resize((int(im.width * s), int(im.height * s)), Image.LANCZOS)


def shot(name, w, h, zoom=1.0, fx=0.5, fy=0.5):
    """a gameplay frame, cover-cropped to w x h, zoomed in around (fx, fy)"""
    im = vivid(Image.open(os.path.join(SHOTS, name + ".png")).convert("RGB"), 1.15, 1.05)
    s = max(w / im.width, h / im.height) * zoom
    im = im.resize((int(im.width * s + 0.5), int(im.height * s + 0.5)), Image.LANCZOS)
    x = int(min(max(0, im.width * fx - w / 2), im.width - w)); y = int(min(max(0, im.height * fy - h / 2), im.height - h))
    return im.crop((x, y, x + w, y + h)).convert("RGBA")


def shade(c, side, strength=170):
    """darken one side (left / top) so the title reads"""
    W, H = c.size
    g = Image.new("L", (W, H), 0); d = ImageDraw.Draw(g)
    if side == "left":
        for x in range(W): d.line([(x, 0), (x, H)], fill=int(strength * max(0, 1 - x / (W * 0.62)) ** 1.6))
    elif side == "right":
        for x in range(W): d.line([(x, 0), (x, H)], fill=int(strength * max(0, 1 - (W - x) / (W * 0.62)) ** 1.6))
    else:
        for y in range(H): d.line([(0, y), (W, y)], fill=int(strength * max(0, 1 - y / (H * 0.5)) ** 1.6))
    dark = Image.new("RGBA", (W, H), (255, 255, 255, 255)); dark.putalpha(g)
    c.alpha_composite(dark)


def paste_shadow(canvas, im, x, y, blur=16, off=10, alpha=90):
    x, y = int(x), int(y)
    sh = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    a = im.getchannel("A").point(lambda v: v * alpha // 255)
    blk = Image.new("RGBA", im.size, (20, 6, 24, 255)); blk.putalpha(a)
    sh.alpha_composite(blk, (x, y + off))
    canvas.alpha_composite(sh.filter(ImageFilter.GaussianBlur(blur)))
    canvas.alpha_composite(im, (x, y))


def chip(canvas, text, xy, size, bgc=(255, 106, 58), fg=(255, 255, 255), anchor="l"):
    d = ImageDraw.Draw(canvas)
    f = font(size)
    l, t, r, b = d.textbbox((0, 0), text, font=f)
    w, h = r - l + size * 1.2, size * 1.55
    x, y = xy
    if anchor == "m": x -= w / 2
    d.rounded_rectangle([x, y + size * 0.12, x + w, y + h + size * 0.12], radius=h / 2, fill=(40, 14, 40))
    d.rounded_rectangle([x, y, x + w, y + h], radius=h / 2, fill=bgc, outline=(255, 255, 255), width=max(2, size // 10))
    d.text((x + size * 0.6, y + h / 2), text, font=f, fill=fg, anchor="lm")


def save(im, name, q=90):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name)
    if name.endswith(".jpg"): im.convert("RGB").save(path, quality=q, optimize=True, progressive=True)
    else: im.convert("RGB").save(path, quality=q, method=6)
    print("wrote", name, im.size, flush=True)


PICK = {"cover": "candy-w1", "og": "candy-w2", "card": "meadow-w1", "poster": "desert-w1"}


def build():
    ORANGE, GOLD = (255, 58, 74), (255, 204, 31)
    # cover 1280x720: gameplay full bleed, the title on the left
    c = shot(PICK["cover"], 1280, 720, 1.7, 0.5, 0.6); shade(c, "right")
    t = title_img(560); paste_shadow(c, t, 1280 - t.width - 50, 150)
    chip(c, "JELLY CAR DRIVE", (1280 - 50 - t.width + 20, 150 + t.height + 24), 34, ORANGE)
    chip(c, "1000+ TRACKS", (1280 - 50 - t.width + 310, 150 + t.height + 24), 34, GOLD, (40, 20, 0))
    save(c, "cover.webp")
    # og 1200x630
    c = shot(PICK["og"], 1200, 630, 1.7, 0.5, 0.62); shade(c, "right")
    t = title_img(520); paste_shadow(c, t, 1200 - t.width - 46, 120)
    chip(c, "PLAY FREE ONLINE", (1200 - 46 - t.width / 2, 120 + t.height + 22), 32, ORANGE, anchor="m")
    save(c, "og.jpg", 88)
    # card 600x800: tall gameplay, the title across the top
    c = shot(PICK["card"], 600, 800, 1.5, 0.44, 0.62); shade(c, "top", 150)
    t = title_img(520); paste_shadow(c, t, (600 - t.width) // 2, 34)
    chip(c, "JELLY CAR DRIVE", (300, 34 + t.height + 12), 26, ORANGE, anchor="m")
    save(c, "card.webp")
    # poster 1000x1500
    c = shot(PICK["poster"], 1000, 1500, 1.45, 0.4, 0.62); shade(c, "top", 160)
    t = title_img(860); paste_shadow(c, t, (1000 - t.width) // 2, 70, blur=20, off=14)
    chip(c, "1000+ TRACKS · 20 WORLDS", (500, 70 + t.height + 20), 36, ORANGE, anchor="m")
    save(c, "poster.webp", 88)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
