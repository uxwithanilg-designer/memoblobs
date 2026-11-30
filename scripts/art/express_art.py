"""Runaway Toy Express key art, made from the real game: loads stages in several regions (headless Chrome, muted, the
dev server on PORT, default 3000), lets Rivet run the roofs for a few seconds with the autopilot, throws him into a
jump, and captures a low hero shot from in front of him (the train and the country behind) into
scripts/art/out/express. Then lays the shots out as the site's pictures (a full-bleed scene with a warm edge, the
title, pills and a strip of region snapshots) into public/games/runaway-toy-express/: cover.webp (1280x720),
card.webp (600x800), poster.webp (1000x1500) and og.jpg (1200x630).

usage: PORT=3000 python scripts/art/express_art.py [capture] [build]
"""
import base64
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "runaway-toy-express")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "express")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PORT = os.environ.get("PORT", "3000")
# (name, stage, set, fraction of the leg, viewport, side): 100 stages a region
SCENES = [
    ("mesa", 3, "canyon", 0.3, (1280, 720), 1), ("saguaro", 104, "", 0.3, (1280, 720), 1), ("gulch", 207, "bridge", 0.4, (1280, 720), 1),
    ("frost", 312, "", 0.3, (1280, 720), 1), ("bayou", 409, "", 0.35, (1280, 720), 1), ("prairie", 515, "stampede", 0.3, (1280, 720), 1),
    ("playroom", 606, "", 0.3, (1280, 720), 1), ("ember", 711, "", 0.3, (1280, 720), 1), ("crystal", 805, "", 0.35, (1280, 720), 1),
    ("moon", 913, "", 0.3, (1280, 720), 1), ("candy", 1008, "", 0.3, (1280, 720), 1), ("clock", 1104, "yard", 0.3, (1280, 720), 1),
    ("boss", 10, "showdown", 0.15, (1280, 720), 1),
    ("tall", 3, "plains", 0.25, (720, 1280), -1), ("tall2", 104, "town", 0.35, (720, 1280), -1),
]
ONLY = [s for s in os.environ.get("ONLY", "").split(",") if s]
HIDE = "(() => { const s = document.createElement('style'); s.textContent = 'body * { visibility: hidden !important; } canvas.ex-canvas { visibility: visible !important; } nextjs-portal { display: none !important; }'; document.head.appendChild(s); })()"
DRIVE = """async ([n, set, frac, side]) => {
  const g = window.__express;
  g.stop();
  const draw = g.render.bind(g);
  g.render = () => {};
  g.opts.onHud = () => {}; g.opts.onEvent = () => {}; g.opts.onCheckpoint = () => {};
  g.load(n, 0, 'intro');
  const i = set ? g.plan.legs.findIndex((l) => l.set === set) : 0;
  g.load(n, Math.max(0, i), 'intro');
  g.world.setTime(g.leg.plan.time, g.leg.plan.region, true);
  g.cine = null; g.mode = 'play'; g.autopilot = true;
  g.skipTo(g.leg.end * frac);
  for (let k = 0; k < 150; k++) g.frame(1 / 30);
  g.p.invT = 0; g.lives = 3;
  // into a jump, a moment before the top
  g.autopilot = false; g.jumpPress();
  for (let k = 0; k < 7; k++) g.frame(1 / 30);
  const p = g.p, tall = innerHeight > innerWidth;
  g.hero.root.visible = true;
  // a low shot from in front of Rivet, the train and the country behind him
  g.camera.fov = tall ? 58 : 46; g.camera.updateProjectionMatrix();
  g.camera.position.set(p.x + side * (tall ? 1.3 : 2.6), p.y + 0.55, p.z + (tall ? 4.6 : 5.6));
  g.camera.lookAt(p.x + side * (tall ? 0.2 : -1.4), p.y + (tall ? 1.6 : 1.25), p.z - 4);
  g.render = draw; draw();
  return { region: g.leg.plan.region, set: g.leg.plan.set, z: Math.round(p.z) };
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", args=["--mute-audio", "--use-gl=angle"])
        for name, stage, s, frac, (w, h), side in SCENES:
            if ONLY and name not in ONLY: continue
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1.5)
            pg.goto(f"http://localhost:{PORT}/play?g=runaway-toy-express", wait_until="domcontentloaded", timeout=300000)
            pg.wait_for_function("() => window.__express && window.__express.leg", timeout=300000)
            pg.evaluate(HIDE)
            pg.wait_for_timeout(1500)
            info = pg.evaluate(DRIVE, [stage, s, frac, side])
            data = pg.evaluate("() => { const g = window.__express; g.renderer.render(g.scene, g.camera); return g.renderer.domElement.toDataURL('image/png'); }")
            with open(os.path.join(SHOTS, f"{name}.png"), "wb") as f: f.write(base64.b64decode(data.split(",", 1)[1]))
            print("shot", name, info, flush=True)
            pg.close()
        b.close()


# ---------------------------------------------------------------- layout
def shot(name): return Image.open(os.path.join(SHOTS, f"{name}.png")).convert("RGB")


def cover_fit(im, w, h, fx=0.5, fy=0.5):
    s = max(w / im.width, h / im.height)
    im = im.resize((int(im.width * s + 0.5), int(im.height * s + 0.5)), Image.LANCZOS)
    x, y = int((im.width - w) * fx), int((im.height - h) * fy)
    return im.crop((x, y, x + w, y + h))


def edge(img, side, size, color=(40, 14, 10), alpha=225):
    w, h = img.size
    g = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(g)
    for i in range(size):
        a = int(alpha * (1 - i / size) ** 1.6)
        if side == "left": d.line([(i, 0), (i, h)], fill=color + (a,))
        elif side == "top": d.line([(0, i), (w, i)], fill=color + (a,))
        else: d.line([(0, h - 1 - i), (w, h - 1 - i)], fill=color + (a,))
    img.alpha_composite(g)


def thumb(im, w, h, border=6, angle=0):
    c = cover_fit(im, w, h)
    mask = Image.new("L", (w, h), 0); ImageDraw.Draw(mask).rounded_rectangle((0, 0, w - 1, h - 1), radius=14, fill=255)
    frame = Image.new("RGBA", (w + border * 2, h + border * 2), (0, 0, 0, 0))
    ImageDraw.Draw(frame).rounded_rectangle((0, 0, w + border * 2 - 1, h + border * 2 - 1), radius=18, fill=(255, 244, 220, 255))
    frame.paste(c, (border, border), mask)
    if angle: frame = frame.rotate(angle, resample=Image.BICUBIC, expand=True)
    sh = Image.new("RGBA", (frame.width + 24, frame.height + 24), (0, 0, 0, 0))
    sh.paste(Image.new("RGBA", frame.size, (30, 10, 8, 190)), (12, 14), frame.split()[3])
    sh = sh.filter(ImageFilter.GaussianBlur(4))
    sh.alpha_composite(frame, (4, 4))
    return sh


def strip(img, names, x, y, w, h, gap):
    for i, n in enumerate(names):
        img.alpha_composite(thumb(shot(n), w, h, 6, (-3, 2, -2, 3)[i % 4]), (x + i * (w + gap), y))


def title(img, x, y, size, center=False):
    f = ImageFont.truetype(FONT, size)
    fs = ImageFont.truetype(FONT, int(size * 0.42))
    d0 = ImageDraw.Draw(img)
    sw = max(4, size // 12)
    # "RUNAWAY" small and spaced, then "TOY" and "EXPRESS"
    small = "R U N A W A Y"
    w0 = d0.textlength(small, font=fs)
    tx = x - w0 / 2 if center else x
    for k in range(3, 0, -1): d0.text((tx + k, y + k * 2), small, font=fs, fill=(138, 58, 26))
    d0.text((tx, y), small, font=fs, fill=(255, 231, 184))
    lines = (("TOY", (255, 184, 74), (200, 80, 30)), ("EXPRESS", (91, 232, 216), (26, 122, 114)))
    for i, (txt, col, deep) in enumerate(lines):
        w = d0.textlength(txt, font=f)
        tx = x - w / 2 if center else x
        ty = y + int(size * 0.5) + i * int(size * 0.9)
        for k in range(6, 0, -1):
            d0.text((tx + k * sw * 0.3, ty + k * sw * 0.55), txt, font=f, fill=deep if k < 6 else (40, 14, 10), stroke_width=sw // 2, stroke_fill=deep if k < 6 else (40, 14, 10))
        d0.text((tx, ty), txt, font=f, fill=col, stroke_width=sw // 3, stroke_fill=deep)


def pill(img, x, y, text, size, bg, fg=(255, 255, 255), center=False):
    d = ImageDraw.Draw(img)
    f = ImageFont.truetype(FONT, size)
    w = d.textlength(text, font=f)
    pad = size * 0.8
    x0 = x - (w + pad * 2) / 2 if center else x
    x1, y1 = x0 + w + pad * 2, y + size * 1.6
    r = (y1 - y) / 2
    d.rounded_rectangle((x0 + 3, y + 6, x1 + 3, y1 + 6), radius=r, fill=(40, 14, 10))
    d.rounded_rectangle((x0, y, x1, y1), radius=r, fill=bg)
    d.text((x0 + pad, y + size * 0.22), text, font=f, fill=fg)
    return x1


def build():
    os.makedirs(OUT, exist_ok=True)
    ORANGE, BROWN, TEAL = (242, 96, 46), (40, 14, 10), (42, 168, 160)
    W, H = 1280, 720
    img = cover_fit(shot("mesa"), W, H, 0.5, 0.5).convert("RGBA")
    edge(img, "left", 720); edge(img, "bottom", 240, alpha=160)
    title(img, 56, 40, 118)
    pill(img, 64, 330, "JUMP · SLIDE · CATCH THE TRAIN", 28, ORANGE)
    pill(img, 64, 390, "1200 STAGES · 12 REGIONS", 28, TEAL)
    strip(img, ["frost", "candy", "crystal"], 56, 520, 200, 120, 22)
    img.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=86)

    W, H = 1200, 630
    img = cover_fit(shot("boss"), W, H, 0.5, 0.5).convert("RGBA")
    edge(img, "left", 680); edge(img, "bottom", 200, alpha=150)
    title(img, 48, 30, 108)
    pill(img, 56, 300, "RUN THE ROOFS · PULL THE BRAKE", 26, ORANGE)
    pill(img, 56, 356, "1200 STAGES · 12 REGIONS", 26, TEAL)
    strip(img, ["playroom", "ember", "moon"], 48, 456, 188, 112, 20)
    img.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=88)

    W, H = 600, 800
    img = cover_fit(shot("tall"), W, H, 0.5, 0.62).convert("RGBA")
    edge(img, "top", 380, alpha=225); edge(img, "bottom", 180, alpha=150)
    title(img, W // 2, 22, 88, center=True)
    pill(img, W // 2, 250, "JUMP · SLIDE · CATCH THE TRAIN", 21, ORANGE, center=True)
    img.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=86)

    W, H = 1000, 1500
    img = cover_fit(shot("tall2"), W, H, 0.5, 0.58).convert("RGBA")
    edge(img, "top", 620, alpha=225); edge(img, "bottom", 560, alpha=215)
    title(img, W // 2, 60, 150, center=True)
    pill(img, W // 2, 470, "RUN THE ROOFS · PULL THE BRAKE", 32, ORANGE, center=True)
    strip(img, ["gulch", "prairie", "clock"], 28, H - 300, 280, 170, 30)
    img.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=86)
    print("art written to", OUT)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
