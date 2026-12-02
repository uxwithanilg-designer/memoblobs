"""Stickman Neonstrike key art, made from the real game: loads a stage in each world (headless Chrome, muted, the dev
server on PORT, default 3000), lets the autopilot fight for a few seconds, gathers a crowd of enemy stickmen around
the hero, swings the third hit of a combo (blade trail and sparks flying) and stages a low hero shot from beside the
street looking up past the hero at the neon skyline, then captures it into scripts/art/out/stick. Then lays the shots
out as the site's pictures (a full-bleed scene with a dark edge, the glowing title, pills and a strip of world
snapshots) into public/games/stickman-neonstrike/: cover.webp (1280x720), card.webp (600x800), poster.webp (1000x1500)
and og.jpg (1200x630).

usage: PORT=3000 python scripts/art/stick_art.py [capture] [build]
"""
import base64
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "stickman-neonstrike")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "stick")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PORT = os.environ.get("PORT", "3000")
# (name, stage, viewport, side, hero)
SCENES = [
    ("grid", 8, (1280, 720), 1, "nova"), ("core", 108, (1280, 720), -1, "jade"), ("rain", 208, (1280, 720), 1, "vex"),
    ("dojo", 308, (1280, 720), -1, "ruby"), ("dunes", 408, (1280, 720), 1, "blaze"), ("frost", 508, (1280, 720), -1, "frost"),
    ("forge", 608, (1280, 720), 1, "onyx"), ("sky", 708, (1280, 720), -1, "volt"), ("sewer", 808, (1280, 720), 1, "jade"),
    ("jungle", 908, (1280, 720), -1, "nova"), ("void", 1008, (1280, 720), 1, "echo"), ("citadel", 1108, (1280, 720), -1, "prism"),
    ("tall", 8, (720, 1280), 1, "nova"), ("tall2", 208, (720, 1280), -1, "vex"),
]
ONLY = [s for s in os.environ.get("ONLY", "").split(",") if s]
HIDE = "(() => { const s = document.createElement('style'); s.textContent = 'body * { visibility: hidden !important; } canvas.sn-canvas { visibility: visible !important; } nextjs-portal { display: none !important; }'; document.head.appendChild(s); })()"
DRIVE = """async ([n, side, hero]) => {
  const g = window.__stick;
  g.stop();
  g.render = () => {};
  g.opts.onHud = () => {}; g.opts.onEvent = () => {}; g.opts.onCheckpoint = () => {};
  window.setTimeout = () => 0;
  g.opts.hero = hero;
  g.load(n, 1, 'intro'); g.cine = null; g.mode = 'play'; g.startZone(1); g.cine = null; g.autopilot = true; g.bombs = 0;
  for (let k = 0; k < 150; k++) { g.frame(1 / 30); g.hp = g.maxHp; }
  // gather a crowd around the hero
  const kinds = ['grunt', 'blade', 'gunner', 'grunt', 'blade', 'ninja', 'grunt', 'shield', 'blade'];
  for (let i = 0; i < 9; i++) g.spawnFoe(kinds[i], g.hx + side * (2.2 + i * 1.5) + (Math.random() - 0.5) * 0.6);
  for (let k = 0; k < 26; k++) { g.frame(1 / 30); g.hp = g.maxHp; }
  g.autopilot = false;
  // the third hit of a combo
  g.face = side; g.comboN = 2; g.beginSlash();
  for (let k = 0; k < 5; k++) { g.frame(1 / 30); g.hp = g.maxHp; }
  // no smoke balls or platforms in the way of the picture
  g.blasts.clear(); g.world.platBody.visible = false; g.world.platEdge.visible = false; for (const it of g.items) it.on = false; g.drawProps(0);
  // the camera: low beside the street, looking up past the hero at the skyline
  const tall = innerHeight > innerWidth;
  g.camera.fov = tall ? 60 : 44; g.camera.updateProjectionMatrix();
  g.camera.position.set(g.hx - side * (tall ? 3.2 : 5.2), g.hy + (tall ? 1.6 : 1.4), tall ? 14 : 10.5);
  g.camera.lookAt(g.hx + side * (tall ? 1.2 : 2.8), g.hy + (tall ? 5.6 : 2.8), 0);
  g.world.update(0.001, g.hx, g.hy, g.camera);
  g.renderer.render(g.scene, g.camera);
  return { region: g.plan.region, foes: g.foes.filter((e) => e.on && !e.dead).length };
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", args=["--mute-audio", "--use-gl=angle"])
        for name, stage, (w, h), side, hero in SCENES:
            if ONLY and name not in ONLY: continue
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1.5)
            pg.goto(f"http://localhost:{PORT}/play?g=stickman-neonstrike", wait_until="domcontentloaded", timeout=900000)
            pg.wait_for_function("() => window.__stick && window.__stick.world", timeout=900000)
            pg.evaluate(HIDE)
            pg.wait_for_timeout(1500)
            info = pg.evaluate(DRIVE, [stage, side, hero])
            data = pg.evaluate("() => { const g = window.__stick; g.renderer.render(g.scene, g.camera); return g.renderer.domElement.toDataURL('image/png'); }")
            with open(os.path.join(SHOTS, f"{name}.png"), "wb") as f: f.write(base64.b64decode(data.split(",", 1)[1]))
            print("shot", name, info, flush=True)
            pg.close()
        b.close()


def shot(name): return Image.open(os.path.join(SHOTS, f"{name}.png")).convert("RGB")


def cover_fit(im, w, h, fx=0.5, fy=0.5):
    s = max(w / im.width, h / im.height)
    im = im.resize((int(im.width * s + 0.5), int(im.height * s + 0.5)), Image.LANCZOS)
    x, y = int((im.width - w) * fx), int((im.height - h) * fy)
    return im.crop((x, y, x + w, y + h))


def edge(img, side, size, color=(4, 6, 16), alpha=230):
    w, h = img.size
    g = Image.new("RGBA", (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(g)
    for i in range(size):
        a = int(alpha * (1 - i / size) ** 1.6)
        if side == "left": d.line([(i, 0), (i, h)], fill=color + (a,))
        elif side == "top": d.line([(0, i), (w, i)], fill=color + (a,))
        else: d.line([(0, h - 1 - i), (w, h - 1 - i)], fill=color + (a,))
    img.alpha_composite(g)


def cut(im, c):
    """cut corners (the game's cyber panel shape)"""
    m = Image.new("L", im.size, 0); w, h = im.size
    ImageDraw.Draw(m).polygon([(c, 0), (w, 0), (w, h - c), (w - c, h), (0, h), (0, c)], fill=255)
    out = Image.new("RGBA", im.size, (0, 0, 0, 0)); out.paste(im, (0, 0), m); return out


def thumb(im, w, h, border=4):
    c = cut(cover_fit(im, w, h).convert("RGBA"), 14)
    frame = cut(Image.new("RGBA", (w + border * 2, h + border * 2), (90, 240, 255, 255)), 16); frame.alpha_composite(c, (border, border))
    sh = Image.new("RGBA", (frame.width + 30, frame.height + 30), (0, 0, 0, 0))
    glow = Image.new("RGBA", frame.size, (90, 240, 255, 150)); sh.paste(glow, (15, 15), frame.split()[3]); sh = sh.filter(ImageFilter.GaussianBlur(9))
    sh.alpha_composite(frame, (15, 15)); return sh


def strip(img, names, x, y, w, h, gap):
    for i, n in enumerate(names): img.alpha_composite(thumb(shot(n), w, h), (x + i * (w + gap) - 15, y - 15))


def title(img, x, y, size, center=False):
    """STICKMAN over NEON(cyan)STRIKE(magenta), glowing and slanted, with a blade slash across"""
    f1 = ImageFont.truetype(FONT, int(size * 0.5)); f2 = ImageFont.truetype(FONT, size)
    d = ImageDraw.Draw(img)
    a, b1, b2 = "S T I C K M A N", "NEON", "STRIKE"
    w1 = d.textlength(a, font=f1); wb1 = d.textlength(b1, font=f2); wb2 = d.textlength(b2, font=f2)
    if center and wb1 + wb2 > img.width * 0.94:
        f2 = ImageFont.truetype(FONT, int(size * img.width * 0.94 / (wb1 + wb2))); wb1 = d.textlength(b1, font=f2); wb2 = d.textlength(b2, font=f2)
    tw = wb1 + wb2
    x1 = x - w1 / 2 if center else x + 6
    x2 = x - tw / 2 if center else x
    y2 = y + size * 0.52
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0)); ld = ImageDraw.Draw(layer)
    sw = max(3, size // 22)
    for k in range(5, 0, -1): ld.text((x2 + k * 0.6, y2 + k * 1.3), b1 + b2, font=f2, fill=(4, 8, 20, 255), stroke_width=sw, stroke_fill=(4, 8, 20, 255))
    ld.text((x1, y), a, font=f1, fill=(244, 251, 255, 255), stroke_width=max(2, sw - 2), stroke_fill=(4, 8, 20, 255))
    ld.text((x2, y2), b1, font=f2, fill=(90, 240, 255, 255), stroke_width=sw, stroke_fill=(4, 8, 20, 255))
    ld.text((x2 + wb1, y2), b2, font=f2, fill=(255, 74, 216, 255), stroke_width=sw, stroke_fill=(4, 8, 20, 255))
    # the slash
    sl = Image.new("RGBA", img.size, (0, 0, 0, 0)); sd = ImageDraw.Draw(sl)
    sy = y2 + size * 0.55
    sd.polygon([(x2 - size * 0.25, sy + size * 0.08), (x2 + tw + size * 0.2, sy - size * 0.22), (x2 + tw + size * 0.25, sy - size * 0.19), (x2 - size * 0.2, sy + size * 0.12)], fill=(255, 255, 255, 235))
    layer.alpha_composite(sl.filter(ImageFilter.GaussianBlur(1)))
    glow = layer.filter(ImageFilter.GaussianBlur(16))
    glow = Image.eval(glow, lambda v: min(255, int(v * 0.8)))
    img.alpha_composite(glow); img.alpha_composite(layer)
    return y2 + size * 1.05


def pill(img, x, y, text, size, bg, fg=(4, 14, 24), center=False):
    d = ImageDraw.Draw(img); f = ImageFont.truetype(FONT, size)
    w = d.textlength(text, font=f); pad = size * 0.9
    x0 = x - (w + pad * 2) / 2 if center else x
    x1, y1 = x0 + w + pad * 2, y + size * 1.6
    c = size * 0.45
    poly = lambda dx, dy: [(x0 + c + dx, y + dy), (x1 + dx, y + dy), (x1 - c + dx, y1 + dy), (x0 + dx, y1 + dy)]
    d.polygon(poly(2, 5), fill=(0, 0, 0)); d.polygon(poly(0, 0), fill=bg)
    d.text((x0 + pad, y + size * 0.22), text, font=f, fill=fg); return x1


def build():
    os.makedirs(OUT, exist_ok=True)
    CYAN, PINK = (90, 240, 255), (255, 110, 220)
    W, H = 1280, 720
    img = cover_fit(shot("grid"), W, H, 0.6, 0.5).convert("RGBA")
    edge(img, "left", 720); edge(img, "bottom", 230, alpha=170)
    ty = title(img, 50, 40, 118)
    pill(img, 58, ty + 18, "SLASH · SHOOT · RULE THE STREETS", 25, CYAN)
    pill(img, 58, ty + 74, "1200 STAGES · 12 WORLDS · BOSSES", 25, PINK)
    strip(img, ["rain", "dojo", "void"], 58, 530, 196, 114, 26)
    img.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=86)
    W, H = 1200, 630
    img = cover_fit(shot("rain"), W, H, 0.6, 0.5).convert("RGBA")
    edge(img, "left", 680); edge(img, "bottom", 200, alpha=160)
    ty = title(img, 46, 30, 110)
    pill(img, 54, ty + 14, "SWORD · GUNS · BOMBS · BOSSES", 24, CYAN)
    pill(img, 54, ty + 66, "1200 STAGES · 12 WORLDS", 24, PINK)
    strip(img, ["forge", "frost", "citadel"], 52, 468, 184, 108, 22)
    img.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=88)
    W, H = 600, 800
    img = cover_fit(shot("tall"), W, H, 0.5, 0.55).convert("RGBA")
    edge(img, "top", 420, alpha=225); edge(img, "bottom", 200, alpha=150)
    ty = title(img, W // 2, 30, 96, center=True)
    pill(img, W // 2, ty + 10, "SLASH · SHOOT · RULE THE STREETS", 17, CYAN, center=True)
    img.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=86)
    W, H = 1000, 1500
    img = cover_fit(shot("tall2"), W, H, 0.5, 0.55).convert("RGBA")
    edge(img, "top", 660, alpha=225); edge(img, "bottom", 560, alpha=215)
    ty = title(img, W // 2, 70, 158, center=True)
    pill(img, W // 2, ty + 16, "SWORD · GUNS · BOMBS · BOSSES", 30, CYAN, center=True)
    strip(img, ["dojo", "sky", "jungle"], 40, H - 300, 270, 160, 40)
    img.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=86)
    print("art written to", OUT)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
