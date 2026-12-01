"""Horde Breakers key art, made from the real game: loads stages in several regions (headless Chrome, muted, the dev
server on PORT, default 3000), lets the autopilot fight for a few seconds so the road fills with the horde, tracers
and smoke, then stages a low hero shot from beside the squad looking up the road at the horde (tracers flying into
the crowd) and captures it into scripts/art/out/horde. Then lays the shots out as the site's pictures (a full-bleed
scene with a dark edge, the title, pills and a strip of region snapshots) into public/games/horde-breakers/:
cover.webp (1280x720), card.webp (600x800), poster.webp (1000x1500) and og.jpg (1200x630).

usage: PORT=3000 python scripts/art/horde_art.py [capture] [build]
"""
import base64
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "public", "games", "horde-breakers")
SHOTS = os.path.join(ROOT, "scripts", "art", "out", "horde")
FONT = os.path.join(ROOT, "src", "fonts", "LilitaOne.ttf")
PORT = os.environ.get("PORT", "3000")
# (name, stage, viewport, side, hero)
SCENES = [
    ("suburb", 8, (1280, 720), 1, "maddox"), ("downtown", 112, (1280, 720), -1, "ghost"), ("farm", 215, (1280, 720), 1, "kit"),
    ("desert", 318, (1280, 720), -1, "dex"), ("snow", 422, (1280, 720), 1, "vale"), ("harbor", 527, (1280, 720), -1, "holt"),
    ("bayou", 630, (1280, 720), 1, "juno"), ("carnival", 734, (1280, 720), -1, "nova"), ("woods", 838, (1280, 720), 1, "ray"),
    ("lab", 942, (1280, 720), -1, "nova"), ("wasteland", 1046, (1280, 720), 1, "titan"), ("cemetery", 1150, (1280, 720), -1, "ghost"),
    ("tall", 8, (720, 1280), 1, "maddox"), ("tall2", 734, (720, 1280), -1, "nova"),
]
ONLY = [s for s in os.environ.get("ONLY", "").split(",") if s]
HIDE = "(() => { const s = document.createElement('style'); s.textContent = 'body * { visibility: hidden !important; } canvas.hb-canvas { visibility: visible !important; } nextjs-portal { display: none !important; }'; document.head.appendChild(s); })()"
DRIVE = """async ([n, side, hero]) => {
  const g = window.__horde;
  g.stop();
  const draw = g.render.bind(g);
  g.render = () => {};
  g.opts.onHud = () => {}; g.opts.onEvent = () => {}; g.opts.onCheckpoint = () => {};
  g.opts.hero = hero; g.setHero(hero);
  g.load(n, 0, 'intro'); g.cine = null; g.mode = 'play'; g.autopilot = true;
  for (let i = 0; i < 11; i++) g.addSoldier();
  for (let k = 0; k < 330; k++) { g.frame(1 / 30); g.hp = g.maxHp; }
  // fill the road with a real horde coming at the squad
  g.autopilot = false;
  const kinds = ['walker', 'walker', 'runner', 'walker', 'brute', 'walker', 'runner', 'walker'];
  for (let i = 0; i < 44; i++) g.spawnZed(kinds[i % kinds.length], (Math.random() - 0.5) * 15, g.sz + 13 + Math.pow(Math.random(), 0.7) * 38);
  for (let k = 0; k < 24; k++) { g.frame(1 / 30); g.hp = g.maxHp; }
  g.autopilot = false;
  // a burst of fire up the road
  for (let k = 0; k < 10; k++) { g.frame(1 / 60); g.hp = g.maxHp; }
  g.drawSquad(1 / 60);
  // the camera: low beside the squad, looking up the road past them at the horde
  const tall = innerHeight > innerWidth;
  g.camera.fov = tall ? 64 : 52; g.camera.updateProjectionMatrix();
  g.camera.position.set(g.sx - side * (tall ? 2.6 : 4.2), tall ? 3.4 : 2.9, g.sz - (tall ? 7.5 : 6.5));
  g.camera.lookAt(g.sx + side * (tall ? 0.6 : 1.8), tall ? 2.6 : 2.2, g.sz + 22);
  g.world.light(0.016, g.time, g.camera.position, g.sz);
  g.render = draw; g.renderer.render(g.scene, g.camera);
  return { region: g.plan.region, zeds: g.zeds.filter((z) => z.alive).length, squad: g.squad.length };
}"""


def capture():
    from playwright.sync_api import sync_playwright
    os.makedirs(SHOTS, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", args=["--mute-audio", "--use-gl=angle"])
        for name, stage, (w, h), side, hero in SCENES:
            if ONLY and name not in ONLY: continue
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1.5)
            pg.goto(f"http://localhost:{PORT}/play?g=horde-breakers", wait_until="domcontentloaded", timeout=600000)
            pg.wait_for_function("() => window.__horde && window.__horde.world", timeout=600000)
            pg.evaluate(HIDE)
            pg.wait_for_timeout(1500)
            info = pg.evaluate(DRIVE, [stage, side, hero])
            data = pg.evaluate("() => { const g = window.__horde; g.renderer.render(g.scene, g.camera); return g.renderer.domElement.toDataURL('image/png'); }")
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


def edge(img, side, size, color=(12, 14, 8), alpha=225):
    w, h = img.size
    g = Image.new("RGBA", (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(g)
    for i in range(size):
        a = int(alpha * (1 - i / size) ** 1.6)
        if side == "left": d.line([(i, 0), (i, h)], fill=color + (a,))
        elif side == "top": d.line([(0, i), (w, i)], fill=color + (a,))
        else: d.line([(0, h - 1 - i), (w, h - 1 - i)], fill=color + (a,))
    img.alpha_composite(g)


def rounded(im, r):
    m = Image.new("L", im.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, im.width - 1, im.height - 1], r, fill=255)
    out = Image.new("RGBA", im.size, (0, 0, 0, 0)); out.paste(im, (0, 0), m); return out


def thumb(im, w, h, border=5, angle=0):
    c = rounded(cover_fit(im, w, h).convert("RGBA"), 12)
    frame = rounded(Image.new("RGBA", (w + border * 2, h + border * 2), (242, 194, 48, 255)), 16); frame.alpha_composite(c, (border, border))
    if angle: frame = frame.rotate(angle, resample=Image.BICUBIC, expand=True)
    sh = Image.new("RGBA", (frame.width + 24, frame.height + 24), (0, 0, 0, 0))
    sh.paste(Image.new("RGBA", frame.size, (0, 0, 0, 180)), (12, 14), frame.split()[3]); sh = sh.filter(ImageFilter.GaussianBlur(5))
    sh.alpha_composite(frame, (4, 4)); return sh


def strip(img, names, x, y, w, h, gap):
    for i, n in enumerate(names): img.alpha_composite(thumb(shot(n), w, h, 5, (-3, 2, -2, 3)[i % 4]), (x + i * (w + gap), y))


def title(img, x, y, size, center=False):
    f = ImageFont.truetype(FONT, size); fs = ImageFont.truetype(FONT, int(size * 0.3))
    d = ImageDraw.Draw(img)
    a, b = "HORDE ", "BREAKERS"
    wa, wb = d.textlength(a, font=f), d.textlength(b, font=f)
    tw = wa + wb
    if center and tw > img.width * 0.92:
        # too wide for a tall picture: two lines
        f2 = ImageFont.truetype(FONT, int(size * 0.92)); a2, b2 = "HORDE", "BREAKERS"
        layer = Image.new("RGBA", img.size, (0, 0, 0, 0)); ld = ImageDraw.Draw(layer)
        for txt, col, yy in ((a2, (242, 244, 236, 255), y), (b2, (138, 240, 74, 255), y + size * 0.88)):
            tw2 = d.textlength(txt, font=f2); tx = x - tw2 / 2
            for k in range(6, 0, -1): ld.text((tx + k * 0.5, yy + k * 1.2), txt, font=f2, fill=(20, 24, 14, 255), stroke_width=7, stroke_fill=(20, 24, 14, 255))
            ld.text((tx, yy), txt, font=f2, fill=col, stroke_width=7, stroke_fill=(20, 24, 14, 255))
        layer = layer.rotate(3, resample=Image.BICUBIC, center=(x, y + size)); img.alpha_composite(layer)
        ty = y + size * 1.95
    else:
        tx = x - tw / 2 if center else x
        layer = Image.new("RGBA", img.size, (0, 0, 0, 0)); ld = ImageDraw.Draw(layer)
        for k in range(6, 0, -1): ld.text((tx + k * 0.5, y + k * 1.2), a + b, font=f, fill=(20, 24, 14, 255), stroke_width=7, stroke_fill=(20, 24, 14, 255))
        ld.text((tx, y), a, font=f, fill=(242, 244, 236, 255), stroke_width=7, stroke_fill=(20, 24, 14, 255))
        ld.text((tx + wa, y), b, font=f, fill=(138, 240, 74, 255), stroke_width=7, stroke_fill=(20, 24, 14, 255))
        layer = layer.rotate(3, resample=Image.BICUBIC, center=(tx + tw / 2, y + size / 2))
        glow = layer.filter(ImageFilter.GaussianBlur(14)); img.alpha_composite(Image.eval(glow, lambda v: v // 2)); img.alpha_composite(layer)
        ty = y + size * 1.02
    # the hazard tape under it
    t2 = "ZOMBIE ROAD WAR"; w2 = d.textlength(t2, font=fs); bx = (x - w2 / 2 - fs.size) if center else (x + 6); by = ty
    tape = Image.new("RGBA", img.size, (0, 0, 0, 0)); td = ImageDraw.Draw(tape)
    x0, x1, y0, y1 = bx, bx + w2 + fs.size * 2, by, by + fs.size * 1.6
    td.rectangle([x0, y0 + 5, x1, y1 + 5], fill=(0, 0, 0, 255)); td.rectangle([x0, y0, x1, y1], fill=(242, 194, 48, 255))
    k = int(x0) - 40
    while k < x1:
        td.polygon([(k, y1), (k + 14, y1), (k + 14 + (y1 - y0), y0), (k + (y1 - y0), y0)], fill=(30, 30, 30, 255)); k += 34
    td.rectangle([x0 + fs.size * 0.6, y0 + 3, x1 - fs.size * 0.6, y1 - 3], fill=(242, 194, 48, 255))
    td.text((x0 + fs.size, y0 + fs.size * 0.2), t2, font=fs, fill=(30, 22, 6, 255))
    tape = tape.rotate(3, resample=Image.BICUBIC, center=((x0 + x1) / 2, y0)); img.alpha_composite(tape)


def pill(img, x, y, text, size, bg, fg=(20, 24, 14), center=False):
    d = ImageDraw.Draw(img); f = ImageFont.truetype(FONT, size)
    w = d.textlength(text, font=f); pad = size * 0.9
    x0 = x - (w + pad * 2) / 2 if center else x
    x1, y1 = x0 + w + pad * 2, y + size * 1.6
    d.rounded_rectangle([x0 + 2, y + 5, x1 + 2, y1 + 5], radius=int(size * 0.5), fill=(0, 0, 0)); d.rounded_rectangle([x0, y, x1, y1], radius=int(size * 0.5), fill=bg)
    d.text((x0 + pad, y + size * 0.22), text, font=f, fill=fg); return x1


def build():
    os.makedirs(OUT, exist_ok=True)
    GOLD, GREEN = (242, 194, 48), (154, 240, 90)
    W, H = 1280, 720
    img = cover_fit(shot("suburb"), W, H, 0.55, 0.5).convert("RGBA")
    edge(img, "left", 700); edge(img, "bottom", 230, alpha=160)
    title(img, 52, 44, 104)
    pill(img, 60, 300, "HOLD THE ROAD · GROW THE SQUAD", 26, GOLD)
    pill(img, 60, 356, "1200 STAGES · 12 REGIONS · BOSSES", 26, GREEN)
    strip(img, ["downtown", "carnival", "cemetery"], 56, 520, 200, 120, 22)
    img.convert("RGB").save(os.path.join(OUT, "cover.webp"), quality=86)
    W, H = 1200, 630
    img = cover_fit(shot("desert"), W, H, 0.55, 0.5).convert("RGBA")
    edge(img, "left", 660); edge(img, "bottom", 200, alpha=150)
    title(img, 46, 34, 98)
    pill(img, 54, 284, "GUNS · BOMBS · SQUAD · BOSSES", 24, GOLD)
    pill(img, 54, 338, "1200 STAGES · 12 REGIONS", 24, GREEN)
    strip(img, ["snow", "harbor", "wasteland"], 48, 456, 188, 112, 20)
    img.convert("RGB").save(os.path.join(OUT, "og.jpg"), quality=88)
    W, H = 600, 800
    img = cover_fit(shot("tall"), W, H, 0.5, 0.55).convert("RGBA")
    edge(img, "top", 400, alpha=220); edge(img, "bottom", 180, alpha=140)
    title(img, W // 2, 26, 86, center=True)
    pill(img, W // 2, 262, "HOLD THE ROAD · GROW THE SQUAD", 18, GOLD, center=True)
    img.convert("RGB").save(os.path.join(OUT, "card.webp"), quality=86)
    W, H = 1000, 1500
    img = cover_fit(shot("tall2"), W, H, 0.5, 0.55).convert("RGBA")
    edge(img, "top", 640, alpha=220); edge(img, "bottom", 560, alpha=210)
    title(img, W // 2, 60, 140, center=True)
    pill(img, W // 2, 430, "GUNS · BOMBS · SQUAD · BOSSES", 30, GOLD, center=True)
    strip(img, ["farm", "bayou", "lab"], 28, H - 300, 280, 170, 30)
    img.convert("RGB").save(os.path.join(OUT, "poster.webp"), quality=86)
    print("art written to", OUT)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["capture", "build"]
    if "capture" in steps: capture()
    if "build" in steps: build()
